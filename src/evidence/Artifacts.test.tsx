import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
import { createFixtureBackend, fixtureError } from '../fixtures/backend'

describe('confidential artifact access', () => {
  it('revokes the previous account\'s preview URL and requires fresh PNG consent after an account switch', async () => {
    const NativeURL = URL
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends NativeURL {
      static createObjectURL() { return 'blob:previous-account-preview' }
      static revokeObjectURL = revoke
    })
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'View Browser failure screenshot' }))
    await user.click(screen.getByRole('button', { name: 'Fetch confidential PNG' }))
    await screen.findByRole('img', { name: 'Browser failure screenshot' })
    await act(async () => { await client.login({ username: 'invitee', password: 'fixture-invitee-password' }) })
    expect(revoke).toHaveBeenCalledWith('blob:previous-account-preview')
    expect(screen.queryByRole('img', { name: 'Browser failure screenshot' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'View Browser failure screenshot' }))
    expect(screen.getByRole('dialog', { name: 'Confidential PNG evidence' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Browser failure screenshot' })).not.toBeInTheDocument()
  })

  it('discards obsolete evidence after same-person reauthentication without leaving the read controls stuck', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let release!: () => void
    let started!: () => void
    const reading = new Promise<void>((resolve) => { started = resolve })
    const createUrl = vi.fn(() => 'blob:obsolete-evidence')
    const NativeURL = URL
    vi.stubGlobal('URL', class extends NativeURL {
      static createObjectURL = createUrl
      static revokeObjectURL = vi.fn()
    })
    const client = new MonitoringClient(async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input).includes('/artifacts/') && response.headers.get('Content-Type')?.startsWith('image/png')) {
        return new Promise<Response>((resolve) => { release = () => resolve(response); started() })
      }
      return response
    })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'View Browser failure screenshot' }))
    await user.click(screen.getByRole('button', { name: 'Fetch confidential PNG' }))
    await reading
    try {
      await act(async () => { await client.login({ username: 'operator', password: 'fixture-only-password' }); release() })
      expect(screen.getByRole('button', { name: 'View Browser failure screenshot' })).toBeEnabled()
      expect(createUrl).not.toHaveBeenCalled()
      expect(screen.queryByRole('img', { name: 'Browser failure screenshot' })).not.toBeInTheDocument()
    } finally { release() }
  })

  it('requires PNG consent, derives a local content endpoint and renders JSON as inert text', async () => {
    const NativeURL = URL
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends NativeURL {
      static createObjectURL() { return 'blob:http://localhost:5173/fixture-png' }
      static revokeObjectURL = revoke
    })
    const backend = createFixtureBackend({ authenticated: true })
    const contentRequests: URL[] = []
    const transport: typeof fetch = async (input, init) => {
      const url = new URL(String(input), 'http://localhost:5173')
      const response = await backend.fetch(input, init)
      if (url.pathname === '/api/v1/jobs/7/artifacts') {
        const page = await response.json() as Schema<'ArtifactPage'>
        page.items.forEach((item) => { item.content_url = 'https://unsafe.example.test/arbitrary-file' })
        return Response.json(page)
      }
      if (/\/artifacts\/[^/]+$/.test(url.pathname)) contentRequests.push(url)
      return response
    }
    const user = userEvent.setup()
    const rendered = render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'View Browser failure screenshot' }))
    const dialog = screen.getByRole('dialog', { name: 'Confidential PNG evidence' })
    expect(within(dialog).getByText(/not guaranteed credential-redacted/)).toBeInTheDocument()
    expect(contentRequests).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Fetch confidential PNG' }))
    expect(await screen.findByRole('img', { name: 'Browser failure screenshot' })).toBeInTheDocument()
    expect(contentRequests[0].origin).toBe('http://localhost:5173')
    expect(contentRequests[0].pathname).toMatch(/^\/api\/v1\/jobs\/7\/artifacts\/[0-9a-f-]{36}$/)
    await user.click(screen.getByRole('button', { name: 'View Required check result' }))
    expect(await screen.findByText(/<img src=x onerror=/, { selector: 'pre' })).toBeInTheDocument()
    expect(document.querySelector('pre img')).toBeNull()
    rendered.unmount()
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost:5173/fixture-png')
  })

  it.each([404, 409, 410])('handles artifact HTTP %i availability without changing recorded passing checks', async (status) => {
    const backend = createFixtureBackend({ authenticated: true })
    const transport: typeof fetch = async (input, init) => String(input).endsWith('/2ac80265-148d-4d55-9d4f-95e512c13a5c')
      ? fixtureError(status, 'evidence_unavailable', 'The requested evidence is no longer available.') : backend.fetch(input, init)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'View Required check result' }))
    expect(await screen.findByText(new RegExp(`Artifact content .*HTTP ${status}`))).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Worker verification' })).getAllByText('passed').length).toBeGreaterThan(0)
    expect(within(screen.getByRole('region', { name: 'Publication evidence' })).getByText('verified')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View Expired check log' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'View Withheld native evidence' })).toBeDisabled()
  })
})
