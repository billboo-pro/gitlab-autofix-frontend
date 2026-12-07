import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
import { createFixtureBackend } from '../fixtures/backend'
import { stubViewport } from '../test/viewport'

describe('deliberate operator controls', () => {
  it.each(['applied', 'refused'] as const)('ignores a late A %s response after B starts reviewing a different intent', async (outcome) => {
    const backend = createFixtureBackend({ authenticated: true })
    let release!: () => void
    let started!: () => void
    const submitted = new Promise<void>((resolve) => { started = resolve })
    let controls = 0
    const client = new MonitoringClient(async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') {
        controls++
        return new Promise<Response>((resolve) => { release = () => resolve(response); started() })
      }
      return response
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    const form = await screen.findByRole('region', { name: 'Manual start' })
    await user.selectOptions(within(form).getByLabelText('Project'), '123')
    await user.type(screen.getByLabelText('Resource number (IID)'), outcome === 'applied' ? '72' : '999')
    await user.click(screen.getByRole('button', { name: 'Review start' }))
    await user.click(screen.getByRole('button', { name: 'Queue work' }))
    await submitted
    try {
      await act(async () => { await client.login({ username: 'invitee', password: 'fixture-invitee-password' }) })
      const nextForm = await screen.findByRole('region', { name: 'Manual start' })
      await user.selectOptions(within(nextForm).getByLabelText('Project'), '123')
      await user.type(screen.getByLabelText('Resource number (IID)'), '91')
      await user.click(screen.getByRole('button', { name: 'Review start' }))
      expect(screen.queryByRole('dialog', { name: 'Confirm manual start' })).toBeInTheDocument()
      await act(async () => { release() })
      expect(screen.queryByRole('dialog', { name: 'Confirm manual start' })).toBeInTheDocument()
      expect(screen.queryByText(/Control outcome unknown/)).not.toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Recorded control request' })).not.toBeInTheDocument()
      expect(controls).toBe(1)
    } finally { release() }
  })

  it('abandons another account\'s uncertain intent with an explanation and never retries it for the new operator', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let starts = 0
    const client = new MonitoringClient(async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') {
        starts++
        throw new TypeError('Lost response after the first account committed work')
      }
      return response
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    const form = await screen.findByRole('region', { name: 'Manual start' })
    await user.selectOptions(within(form).getByLabelText('Project'), '123')
    await user.type(screen.getByLabelText('Resource number (IID)'), '72')
    await user.click(screen.getByRole('button', { name: 'Review start' }))
    await user.click(screen.getByRole('button', { name: 'Queue work' }))
    await screen.findByText(/Control outcome unknown/)
    await act(async () => { await client.login({ username: 'invitee', password: 'fixture-invitee-password' }) })
    expect(await screen.findByText(/Dashboard account changed/)).toBeInTheDocument()
    expect(screen.getByText(/does not cancel or undo backend work/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry same intent' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Control outcome unknown/)).not.toBeInTheDocument()
    expect(starts).toBe(1)
    expect((await client.jobs({ project_id: 123, resource_type: 'merge_request', resource_iid: 72 })).items).toHaveLength(1)
  })

  it('preserves the key and exact target after a lost start response and follows the one queued job', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const starts: { headers: Headers; body: string }[] = []
    const transport: typeof fetch = async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') {
        starts.push({ headers: new Headers(init.headers), body: String(init.body) })
        if (starts.length === 1) throw new TypeError('Simulated lost response after commit')
      }
      return response
    }
    const client = new MonitoringClient(transport)
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('button', { name: 'Review start' })
    await user.selectOptions(within(screen.getByRole('region', { name: 'Manual start' })).getByLabelText('Project'), '123')
    await user.type(screen.getByLabelText('Resource number (IID)'), '72')
    await user.click(screen.getByRole('button', { name: 'Review start' }))
    expect(starts).toHaveLength(0)
    await user.click(within(screen.getByRole('dialog', { name: 'Confirm manual start' })).getByRole('button', { name: 'Queue work' }))
    expect(await screen.findByText(/Control outcome unknown/)).toBeInTheDocument()
    // Navigating must not turn a matching retry into a new intent/key.
    await user.click(screen.getByRole('link', { name: 'Jobs' }))
    await user.click(screen.getByRole('button', { name: 'Retry same intent' }))
    const result = await screen.findByRole('region', { name: 'Recorded action result' })
    expect(within(result).getByText('queued')).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Linked job' })).findByText('queued')).toBeInTheDocument()
    expect(starts).toHaveLength(2)
    expect(starts[0].headers.get('Idempotency-Key')).toBe(starts[1].headers.get('Idempotency-Key'))
    expect(starts[0].headers.get('Idempotency-Key')).not.toBe(starts[0].headers.get('X-CSRF-Token'))
    expect(starts[0].body).toBe(starts[1].body)
    expect(JSON.parse(starts[0].body)).toEqual({ project_id: 123, resource_type: 'merge_request', resource_iid: 72, model: 'litellm/tencent-kimi-k3.1-pro' })
    const queued = await client.jobs({ project_id: 123, resource_type: 'merge_request', resource_iid: 72 })
    expect(queued.items).toHaveLength(1)
    expect(queued.items[0].lifecycle).toBe('queued')
  })

  it.each(['wide', 'phone'])('confirms cancellation on %s and follows a still-running job instead of claiming it has stopped', async (layout) => {
    stubViewport(layout === 'wide')
    const backend = createFixtureBackend({ authenticated: true })
    const user = userEvent.setup()
    const calls: { url: string; method?: string; body?: BodyInit | null }[] = []
    const transport: typeof fetch = (input, init) => {
      if (init?.method === 'POST') calls.push({ url: String(input), method: init.method, body: init.body })
      return backend.fetch(input, init)
    }
    render(<MemoryRouter initialEntries={['/jobs/10']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Cancel job' }))
    const dialog = screen.getByRole('dialog', { name: 'Confirm job cancellation' })
    expect(within(dialog).getByText(/does not undo commits or MRs/)).toBeInTheDocument()
    expect(calls).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Request cancellation' }))
    expect(await screen.findByRole('region', { name: 'Recorded action result' })).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Linked job' })).findByText('running')).toBeInTheDocument()
    expect(calls).toEqual([{ url: '/api/v1/jobs/10/cancel', method: 'POST', body: '{}' }])
  })

  it.each(['wide', 'phone'])('confirms a budget reset on %s, posts an empty object and never starts work', async (layout) => {
    stubViewport(layout === 'wide')
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/budgets?project_id=123&mr_iid=69']}><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Reset budget' }))
    const dialog = screen.getByRole('dialog', { name: 'Confirm budget reset' })
    expect(within(dialog).getByText(/no refund, automatic start or repair authorization/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Reset count to zero' }))
    expect(await screen.findByText(/Counter is zero/)).toBeInTheDocument()
    expect((await client.budget(123, 69)).attempts_used).toBe(0)
    expect((await client.jobs()).items).toHaveLength(5)
  })

  it.each(['wide', 'phone'])('marks attention seen on %s in one step without resolving its human-required outcome', async (layout) => {
    stubViewport(layout === 'wide')
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Mark seen' }))
    expect(await screen.findByText(/Marked seen, not resolved/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const detail = await client.job(7)
    expect(detail.job.attention.requires_human_review).toBe(true)
    expect(detail.job.attention.acknowledged).toBe(true)
    expect(detail.job.outcome).toBe('canceled')
    expect(detail.publication.status).toBe('verified')
  })

  it('follows a pending accepted action without resubmitting the control', async () => {
    vi.useFakeTimers()
    const backend = createFixtureBackend({ authenticated: true })
    let posts = 0
    let pending = true
    const stamp = '2026-11-01T12:00:00Z'
    const action: Schema<'Action'> = {
      id: 'f20f26ec-89d8-47d4-937e-30d3ddf2e343', kind: 'reset_budget', state: 'pending',
      actor: { kind: 'dashboard_operator', id: 'c19c9ac6-9a85-4424-b828-ea3fceab0e8f', label: 'operator' },
      requested_resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 69 }, job_id: null,
      requested_at: stamp, finished_at: null, replay_count: 0,
      result: { effect: 'pending', job_id: null, attempts_before: null, attempts_after: null, acknowledged_at: null,
        reason_code: null, message: 'Still processing.', applied_at: null },
    }
    const transport: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/attempt-budget/reset')) {
        posts++
        return Response.json({ action_id: action.id, state: 'pending', job_id: null, replayed: false, result: action.result, observed_at: stamp }, { status: 202 })
      }
      if (String(input).endsWith(`/actions/${action.id}`)) {
        return Response.json({ action: pending ? action : { ...action, state: 'applied', finished_at: stamp,
          result: { ...action.result, effect: 'budget_reset', attempts_before: 3, attempts_after: 0, applied_at: stamp } }, observed_at: stamp })
      }
      const response = await backend.fetch(input, init)
      if (String(input).endsWith('/attempt-budget') && !pending) {
        return Response.json({ ...await response.json(), attempts_used: 0, remaining_attempts: 3 })
      }
      return response
    }
    await act(async () => { render(<MemoryRouter initialEntries={['/budgets?project_id=123&mr_iid=69']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reset budget' })) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reset count to zero' })) })
    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect(posts).toBe(1)
    expect(screen.getByRole('button', { name: 'Reset budget' })).toBeDisabled()
    pending = false
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    expect(posts).toBe(1)
    expect(screen.getByRole('button', { name: 'Reset budget' })).toBeEnabled()
  })

  it('preserves an uncertain intent through revocation/relogin while using the new CSRF material', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const headers: Headers[] = []
    const transport: typeof fetch = async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') {
        headers.push(new Headers(init.headers))
        if (headers.length === 1) throw new TypeError('Lost committed response')
      }
      return response
    }
    const user = userEvent.setup()
    render(<MemoryRouter><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    const form = await screen.findByRole('region', { name: 'Manual start' })
    await user.selectOptions(within(form).getByLabelText('Project'), '123')
    await user.type(screen.getByLabelText('Resource number (IID)'), '72')
    await user.click(screen.getByRole('button', { name: 'Review start' }))
    await user.click(screen.getByRole('button', { name: 'Queue work' }))
    await screen.findByText(/Control outcome unknown/)
    backend.revoke()
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await screen.findByRole('heading', { name: 'Sign in to Autofix' })
    expect(screen.queryByText(/Control outcome unknown/)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Username'), 'operator')
    await user.type(screen.getByLabelText('Password'), 'fixture-only-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(await screen.findByRole('button', { name: 'Retry same intent' }))
    await screen.findByRole('region', { name: 'Recorded action result' })
    expect(headers).toHaveLength(2)
    expect(headers[1].get('Idempotency-Key')).toBe(headers[0].get('Idempotency-Key'))
    expect(headers[1].get('X-CSRF-Token')).not.toBe(headers[0].get('X-CSRF-Token'))
  })
})
