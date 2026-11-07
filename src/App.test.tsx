import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { MonitoringClient } from './api/client'
import { createFixtureBackend, fixtureError } from './fixtures/backend'

describe('dashboard authentication', () => {
  it('clears old-principal project views immediately when another account signs in, before its reads finish', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let secondPerson = false
    let finishProjects: ((response: Response) => void) | undefined
    const transport: typeof fetch = async (input, init) => {
      const path = String(input)
      if (path === '/api/v1/projects' && secondPerson) return new Promise<Response>((resolve) => { finishProjects = resolve })
      const response = await backend.fetch(input, init)
      if (path === '/api/v1/auth/login') secondPerson = true
      if (path === '/api/v1/projects') {
        const projects = await response.json()
        projects.items[0].path = 'A-project-snapshot'
        return Response.json(projects)
      }
      return response
    }
    const client = new MonitoringClient(transport)
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('option', { name: /A-project-snapshot/ })
    try {
      await act(async () => { await client.login({ username: 'invitee', password: 'fixture-invitee-password' }) })
      expect(screen.getByText('invitee', { exact: true })).toBeInTheDocument()
      expect(screen.queryByRole('option', { name: /A-project-snapshot/ })).not.toBeInTheDocument()
    } finally {
      await act(async () => { finishProjects?.(Response.json({ items: [], observed_at: '2026-11-02T12:00:00Z' })) })
    }
  })

  it('bootstraps, signs in, logs out and explains that logout is not cancellation', async () => {
    const backend = createFixtureBackend()
    const user = userEvent.setup()
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Sign in to Autofix' })).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Username')).toBeRequired()
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('Password')).toBeRequired()
    await user.type(screen.getByLabelText('Username'), 'operator')
    await user.type(screen.getByLabelText('Password'), 'fixture-only-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', { name: 'Sign in to Autofix' })).toBeInTheDocument()
    expect(screen.getByText(/Logout does not cancel admitted work/)).toBeInTheDocument()
  })

  it('honors a surviving browser session on reload/backend restart and removes views on revocation', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const first = render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument()
    first.unmount()
    backend.restart()
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument()
    backend.revoke()
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(await screen.findByRole('heading', { name: 'Sign in to Autofix' })).toBeInTheDocument()
    expect(screen.getByText(/Session revoked/)).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument()
  })

  it('shows a login throttle countdown without automatically resubmitting credentials', async () => {
    const backend = createFixtureBackend()
    let loginRequests = 0
    const transport: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/auth/login')) {
        loginRequests++
        return fixtureError(429, 'login_throttled', 'Please wait before signing in again.', { retryAfter: 2 })
      }
      return backend.fetch(input, init)
    }
    render(<MemoryRouter><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Sign in to Autofix' })
    vi.useFakeTimers()
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'operator' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fake-password' } })
    await act(async () => { fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form')!) })
    expect(screen.getByRole('button', { name: 'Sign in (2s)' })).toBeDisabled()
    expect(screen.getByLabelText('Password')).toHaveValue('')
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
    expect(loginRequests).toBe(1)
  })
})
