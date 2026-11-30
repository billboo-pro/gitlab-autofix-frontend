import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
import { createFixtureBackend } from '../fixtures/backend'
import { stubViewport } from '../test/viewport'

describe('cursor-filtered job history', () => {
  it('passes opaque cursors unchanged and starts at newest results when filters change', async () => {
    const backend = createFixtureBackend({ authenticated: true, pageSize: 2 })
    const requests: URL[] = []
    let firstCursor: string | null = null
    const transport: typeof fetch = async (input, init) => {
      const url = new URL(String(input), 'http://localhost:5173')
      const response = await backend.fetch(input, init)
      if (url.pathname === '/api/v1/jobs') {
        requests.push(url)
        if (requests.length === 1) firstCursor = ((await response.clone().json()) as Schema<'JobPage'>).next_cursor
      }
      return response
    }
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    const history = await screen.findByRole('table', { name: 'Job history' })
    expect(within(history).getByRole('link', { name: 'Job #11' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Older' }))
    expect(await screen.findByRole('link', { name: 'Job #9' })).toBeInTheDocument()
    expect(requests.at(-1)!.searchParams.get('cursor')).toBe(firstCursor)
    expect(firstCursor).toContain('/&?=')
    await user.selectOptions(screen.getByLabelText('Lifecycle'), 'finished')
    await user.click(screen.getByRole('button', { name: 'Apply filters' }))
    expect(await screen.findByRole('button', { name: 'Newest' })).toBeDisabled()
    expect(requests.at(-1)!.searchParams.get('lifecycle')).toBe('finished')
    expect(requests.at(-1)!.searchParams.has('cursor')).toBe(false)
    expect(await screen.findByRole('link', { name: 'Job #7' })).toBeInTheDocument()
  })
})

describe('phone job-summary seam', () => {
  it('mounts cards instead of a duplicate table while retaining outcomes and attention', async () => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter initialEntries={['/jobs']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    const history = await screen.findByRole('list', { name: 'Job history' })
    expect(within(history).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const queued = within(within(history).getByRole('listitem', { name: 'Job #11' }))
    expect(queued.getByRole('link', { name: 'Job #11' })).toHaveAttribute('href', '/jobs/11')
    expect(queued.getByText('Add pagination to project search')).toBeInTheDocument()
    expect(queued.getByText(/demo\/project.*#91/)).toBeInTheDocument()
    expect(queued.getByText('queued')).toBeInTheDocument()
    expect(queued.getByText('Not terminal')).toBeInTheDocument()
    expect(queued.getByText('Waiting for an available worker')).toBeInTheDocument()
    const blocked = within(within(history).getByRole('listitem', { name: 'Job #9' }))
    expect(blocked.getByText('needs human')).toBeInTheDocument()
    expect(blocked.getByText('Unseen · review required')).toBeInTheDocument()
    expect(blocked.getByText('worker checks')).toBeInTheDocument()
    const legacy = within(within(history).getByRole('listitem', { name: 'Job #4' }))
    expect(legacy.getByText('Historical title not recorded')).toBeInTheDocument()
    expect(legacy.getByText('Project not recorded')).toBeInTheDocument()
    expect(within(history).queryByRole('button', { name: /Mark seen/ })).not.toBeInTheDocument()
  })

  it('keeps the card acknowledgment named and marks seen without resolving the outcome', async () => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    const mutations: { path: string; method: string }[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method && init.method !== 'GET') mutations.push({ path: String(input), method: init.method })
      return backend.fetch(input, init)
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    const attention = await screen.findByRole('list', { name: 'Unseen attention jobs' })
    const card = within(within(attention).getByRole('listitem', { name: 'Job #9' }))
    const acknowledge = card.getByRole('button', { name: 'Mark seen: job #9' })
    expect(acknowledge).toBeEnabled()
    await user.click(acknowledge)
    expect(await screen.findByText(/Marked seen, not resolved/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mutations).toEqual([{ path: '/api/v1/jobs/9/acknowledgment', method: 'PUT' }])
    const detail = await client.job(9)
    expect(detail.job.attention).toMatchObject({ requires_human_review: true, acknowledged: true })
    expect(detail.job.outcome).toBe('needs_human')
  })

  it.each(['held', 'draining', 'unknown'] as const)('keeps acknowledgment visible but disabled while automation is %s', async (automationState) => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true, automationState })
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    const attention = await screen.findByRole('list', { name: 'Unseen attention jobs' })
    expect(within(attention).getByRole('button', { name: 'Mark seen: job #9' })).toBeDisabled()
  })

  it('pauses card acknowledgment when its retained attention snapshot is stale', async () => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    let disconnected = false
    const client = new MonitoringClient((input, init) => {
      const url = new URL(String(input), 'http://localhost:5173')
      if (disconnected && url.pathname === '/api/v1/jobs' && url.searchParams.get('attention') === 'unacknowledged') throw new TypeError('Owned fixture attention read disconnected')
      return backend.fetch(input, init)
    })
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    const attention = await screen.findByRole('list', { name: 'Unseen attention jobs' })
    expect(within(attention).getByRole('button', { name: 'Mark seen: job #9' })).toBeEnabled()
    disconnected = true
    act(() => { window.dispatchEvent(new Event('online')) })
    await screen.findByText('Stale / disconnected.')
    expect(within(attention).getByRole('button', { name: 'Mark seen: job #9' })).toBeDisabled()
  })
})
