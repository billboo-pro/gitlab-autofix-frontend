import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { startDashboard } from './startup'

describe('configured dashboard browser origin', () => {
  it('blocks an unapproved origin before sending any API request', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    vi.stubGlobal('fetch', fetch)
    await startDashboard({ render: (node) => { render(node) } }, {
      origin: 'https://unapproved.example.test',
      allowedOrigins: ['http://localhost:5173'],
      mode: 'backend',
    })
    expect(screen.getByRole('heading', { name: 'Dashboard origin not permitted' })).toBeInTheDocument()
    expect(screen.getByText(/No API requests were sent/)).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['http://public.example.test', 'https://dashboard.example.test/path', 'https://dashboard.example.test/',
    'https://operator:password@dashboard.example.test', 'https://*.example.test', 'https://dashboard.example.test?origin=other'])(
    'rejects invalid configured origin %s before sending any API request', async (origin) => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    vi.stubGlobal('fetch', fetch)
    await startDashboard({ render: (node) => { render(node) } }, {
      origin, allowedOrigins: ['http://localhost:5173', origin], mode: 'backend',
    })
    expect(screen.getByRole('heading', { name: 'Dashboard configuration invalid' })).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['http://localhost:5173', 'http://127.0.0.1:5173', 'https://dashboard.example.test'])(
    'starts isolated fixtures at the configured origin %s without network fallback', async (origin) => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    vi.stubGlobal('fetch', fetch)
    await act(async () => {
      await startDashboard({ render: (node) => { render(node) } }, {
        origin, allowedOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173', 'https://dashboard.example.test'], mode: 'fixtures',
      })
    })
    expect(await screen.findByRole('heading', { name: 'Sign in to Autofix' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Fixture mode' })).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })
})
