import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import { stubViewport } from '../test/viewport'

describe('Automation Hold public dashboard seam', () => {
  it.each([
    ['operator', 'wide'], ['invitee', 'wide'], ['operator', 'phone'], ['invitee', 'phone'],
  ] as const)('gives %s the same hold control on %s, never HTTP enable', async (username, layout) => {
    stubViewport(layout === 'wide')
    const backend = createFixtureBackend({ authenticated: true, automationState: 'held' })
    const posts: { path: string; body: unknown }[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method === 'POST') posts.push({ path: String(input), body: JSON.parse(String(init.body)) })
      return backend.fetch(input, init)
    })
    await client.session()
    if (username === 'invitee') await client.login({ username, password: 'fixture-invitee-password' })
    posts.length = 0
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    const hold = await screen.findByRole('region', { name: 'Automation Hold' })
    expect(within(hold).getByText('held')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review start' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /enable|resume automation/i })).not.toBeInTheDocument()
    await user.click(within(hold).getByRole('button', { name: 'Request hold' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Confirm Automation Hold' })).getByRole('button', { name: 'Establish hold' }))
    expect(await screen.findByRole('region', { name: 'Recorded control request' })).toBeInTheDocument()
    expect(posts).toEqual([{ path: '/api/v1/automation/hold', body: { runtime_id: 'abb1ac0f-3dcb-457e-a9a2-8b1a977096e8' } }])
    expect((await client.jobs()).items).toHaveLength(5)
  })

  it.each([
    ['held', '/', 'Review start', 'wide'], ['draining', '/jobs/10', 'Cancel job', 'wide'], ['unknown', '/budgets?project_id=123&mr_iid=69', 'Reset budget', 'wide'],
    ['held', '/', 'Review start', 'phone'], ['draining', '/jobs/10', 'Cancel job', 'phone'], ['unknown', '/budgets?project_id=123&mr_iid=69', 'Reset budget', 'phone'],
  ] as const)('keeps %s ordinary mutations blocked on %s (%s, %s)', async (state, route, label, layout) => {
    stubViewport(layout === 'wide')
    const backend = createFixtureBackend({ authenticated: true, automationState: state })
    render(<MemoryRouter initialEntries={[route]}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: label })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /enable|resume automation/i })).not.toBeInTheDocument()
  })

  it('preserves one uncertain hold intent and retries only through an explicit user action', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const submitted: { key: string | null; body: string }[] = []
    const client = new MonitoringClient(async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input) === '/api/v1/automation/hold' && init?.method === 'POST') {
        submitted.push({ key: new Headers(init.headers).get('Idempotency-Key'), body: String(init.body) })
        if (submitted.length === 1) throw new TypeError('Owned fixture lost hold response')
      }
      return response
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Request hold' }))
    await user.click(screen.getByRole('button', { name: 'Establish hold' }))
    expect(await screen.findByText('Control outcome unknown')).toBeInTheDocument()
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(submitted).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Retry same intent' }))
    expect(await screen.findByText('Matching replay: no additional effect.')).toBeInTheDocument()
    expect(submitted).toHaveLength(2)
    expect(submitted[1]).toEqual(submitted[0])
  })

  it('does not let a late pre-hold health response re-enable ordinary controls', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let reads = 0
    let release!: () => void
    let started!: () => void
    const pending = new Promise<void>((resolve) => { started = resolve })
    const client = new MonitoringClient(async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input) === '/api/v1/health' && ++reads === 2) {
        return new Promise<Response>((resolve) => { release = () => resolve(response); started() })
      }
      return response
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('button', { name: 'Request hold' })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await pending
    try {
      await user.click(screen.getByRole('button', { name: 'Request hold' }))
      await user.click(screen.getByRole('button', { name: 'Establish hold' }))
      await screen.findByRole('region', { name: 'Recorded control request' })
      await act(async () => { release() })
      expect(screen.getByRole('button', { name: 'Review start' })).toBeDisabled()
    } finally { release() }
  })

  it('keeps controls blocked while shutdown is establishing its held boundary', async () => {
    const backend = createFixtureBackend({ authenticated: true, automationState: 'enabled' })
    backend.setHealthStatus('stopping')
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    const hold = await screen.findByRole('region', { name: 'Automation Hold' })
    expect(await screen.findByRole('button', { name: 'Review start' })).toBeDisabled()
    expect(within(hold).getByRole('button', { name: 'Request hold' })).toBeDisabled()
    expect(within(hold).getByText('stopping')).toBeInTheDocument()
    expect(within(hold).getByText(/ownership is retained/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /enable|resume automation/i })).not.toBeInTheDocument()
  })
})
