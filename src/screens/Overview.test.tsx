import { act, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import userEvent from '@testing-library/user-event'

describe('live overview', () => {
  it('shows queue/capacity and retains visibly stale data through disconnection and recovery', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    const queue = await screen.findByRole('table', { name: 'Queued jobs' })
    expect(within(queue).getByRole('link', { name: 'Job #11' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Running jobs' })).toBeInTheDocument()
    expect(screen.getByText('Available memory')).toBeInTheDocument()
    backend.setDisconnected(true)
    act(() => { window.dispatchEvent(new Event('online')) })
    expect((await screen.findAllByText(/Stale \/ disconnected/)).length).toBeGreaterThan(0)
    expect(within(queue).getByRole('link', { name: 'Job #11' })).toBeInTheDocument()
    backend.setDisconnected(false)
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(screen.queryByText(/Retaining the last overview snapshot/)).not.toBeInTheDocument()
  })

  it('does not overlap slow polls and marks a retained snapshot stale after five seconds', async () => {
    vi.useFakeTimers()
    const backend = createFixtureBackend({ authenticated: true })
    let overviewCalls = 0
    let active = 0
    let maxActive = 0
    let finish!: () => void
    const transport: typeof fetch = async (input, init) => {
      if (String(input) !== '/api/v1/overview') return backend.fetch(input, init)
      overviewCalls++
      active++
      maxActive = Math.max(maxActive, active)
      try {
        if (overviewCalls === 2) await new Promise<void>((resolve, reject) => {
          finish = resolve
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
        })
        return await backend.fetch(input, init)
      } finally { active-- }
    }
    await act(async () => { render(<MemoryRouter><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>) })
    expect(screen.getByRole('table', { name: 'Queued jobs' })).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
    act(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('online')) })
    expect(maxActive).toBe(1)
    expect(overviewCalls).toBe(2)
    expect(screen.getByText(/No fresh response within five seconds/)).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Queued jobs' })).toBeInTheDocument()
    await act(async () => { finish() })
    expect(screen.queryByText(/No fresh response within five seconds/)).not.toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(1999) })
    expect(overviewCalls).toBe(2)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(overviewCalls).toBe(3)
    expect(maxActive).toBe(1)
  })

  it('displays degraded health even when the HTTP response is successful', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    backend.setHealthStatus('degraded')
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByText('degraded')).toBeInTheDocument()
    expect(screen.getByText('1 / 2')).toBeInTheDocument()
  })

  it('lets the operator mark an attention item seen directly without resolving it', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Mark seen: job #7' }))
    expect(await screen.findByText(/Marked seen, not resolved/)).toBeInTheDocument()
    const job = await client.job(7)
    expect(job.job.attention).toMatchObject({ acknowledged: true, requires_human_review: true })
    expect(job.publication.status).toBe('verified')
  })
})
