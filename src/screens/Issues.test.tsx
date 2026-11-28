import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import type { Schema } from '../api/types'
import userEvent from '@testing-library/user-event'

const snapshot: Schema<'ReadyIssuePage'> = {
  items: [{
    project_id: 123, issue_iid: 45, title: 'Ready parser issue', assigned_owner_id: 7, readiness: 'ready',
    created_at: '2026-11-18T09:30:00Z', updated_at: '2026-11-20T00:00:00Z', blocked_by: [],
    web_url: 'https://gitlab.example.test/demo/project/-/issues/45',
    job: null, can_run: true, run_block_reason: null,
  }, {
    project_id: 123, issue_iid: 91, title: 'Ready build issue', assigned_owner_id: 7, readiness: 'ready',
    created_at: '2026-11-19T14:15:00Z', updated_at: '2026-11-20T01:00:00Z',
    blocked_by: [
      {
        project_id: 123, issue_iid: 12, reference: '#12', title: 'Closed schema prerequisite',
        web_url: 'https://gitlab.example.test/demo/project/-/issues/12',
      },
      {
        project_id: null, issue_iid: 7, reference: 'platform/core#7', title: 'External contract',
        web_url: null,
      },
    ],
    web_url: 'https://gitlab.example.test/demo/project/-/issues/91',
    job: null, can_run: true, run_block_reason: null,
  }],
  page: 1, page_size: 10, next_page: null, owner_id: 7,
  availability: 'available', stale: false, reason: null,
  gitlab_observed_at: '2026-11-20T00:00:00Z', observed_at: '2026-11-20T00:00:00Z',
}

describe('ready issues', () => {
  it('shows owner, readiness and a deliberate Queue fix control', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const transport: typeof fetch = (input, init) => String(input).startsWith('/api/v1/projects/123/ready-issues?')
      ? Promise.resolve(Response.json(snapshot)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/issues?project_id=123']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    expect(await screen.findByText('Ready parser issue')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ready issues' })).toBeInTheDocument()
    expect(screen.getAllByText('#7')[0]).toBeInTheDocument()
    expect(screen.getByText('2026-11-18 09:30:00 UTC')).toBeInTheDocument()
    expect(screen.getByText('2026-11-19 14:15:00 UTC')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Issue #12' })).toHaveAttribute('href', 'https://gitlab.example.test/demo/project/-/issues/12')
    expect(screen.getByText(/Closed schema prerequisite/)).toBeInTheDocument()
    expect(screen.getByText('platform/core#7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Queue fix: issue #45' })).toBeEnabled()
    expect(screen.getByRole('link', { name: 'Open issue #45 in GitLab' })).toHaveAttribute('href', snapshot.items[0].web_url)
  })

  it('filters issues by Blocker status (None and Blocked) based solely on blocked_by values', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let fetches = 0
    const transport: typeof fetch = (input, init) => {
      if (String(input).startsWith('/api/v1/projects/123/ready-issues?')) {
        fetches += 1
        return Promise.resolve(Response.json(snapshot))
      }
      return backend.fetch(input, init)
    }
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/issues?project_id=123']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    expect(await screen.findByText('Ready parser issue')).toBeInTheDocument()
    expect(screen.getByText('Ready build issue')).toBeInTheDocument()
    const filter = screen.getByLabelText('Blocker status')
    expect(filter).toHaveValue('')
    expect(Array.from((filter as HTMLSelectElement).options).map((option) => option.text)).toEqual(['All', 'None', 'Blocked'])

    await user.selectOptions(filter, 'None')
    expect(filter).toHaveValue('none')
    expect(screen.getByText('Ready parser issue')).toBeInTheDocument()
    expect(screen.queryByText('Ready build issue')).not.toBeInTheDocument()

    await user.selectOptions(filter, 'Blocked')
    expect(filter).toHaveValue('blocked')
    expect(screen.queryByText('Ready parser issue')).not.toBeInTheDocument()
    expect(screen.getByText('Ready build issue')).toBeInTheDocument()

    await user.selectOptions(filter, 'All')
    expect(screen.getByText('Ready parser issue')).toBeInTheDocument()
    expect(screen.getByText('Ready build issue')).toBeInTheDocument()
    expect(fetches).toBe(1)
  })

  it('shows an empty filter notice when no issues match the selected blocker status and rejects unsupported values', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const unblockedOnly: Schema<'ReadyIssuePage'> = { ...snapshot, items: [snapshot.items[0]] }
    const transport: typeof fetch = (input, init) => String(input).startsWith('/api/v1/projects/123/ready-issues?')
      ? Promise.resolve(Response.json(unblockedOnly)) : backend.fetch(input, init)
    const { unmount } = render(<MemoryRouter initialEntries={['/issues?project_id=123&blocker_status=blocked']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    expect(await screen.findByText('No ready issues on this page match blocker status: Blocked.')).toBeInTheDocument()
    unmount()

    render(<MemoryRouter initialEntries={['/issues?project_id=123&blocker_status=unknown']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)
    expect(await screen.findByText(/Choose a configured project, issue page from 1 to 100 and supported blocker status/)).toBeInTheDocument()
  })

  it('keeps cancellation available for a fresh job when only issue metadata is stale', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const detail: Schema<'JobDetail'> = await (await backend.fetch('/api/v1/jobs/11')).json()
    const staleSnapshot: Schema<'ReadyIssuePage'> = { ...snapshot, stale: true, availability: 'cached',
      reason: 'Issue metadata is stale.', items: [{ ...snapshot.items[0], issue_iid: 91, title: 'Ready build issue',
        web_url: 'https://gitlab.example.test/demo/project/-/issues/91', job: detail.job, can_run: false, run_block_reason: 'Automation is held.' }] }
    const transport: typeof fetch = (input, init) => String(input).startsWith('/api/v1/projects/123/ready-issues?')
      ? Promise.resolve(Response.json(staleSnapshot)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/issues?project_id=123']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    await screen.findByText('Ready build issue')
    expect(screen.getByRole('button', { name: 'Queue fix: issue #91' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel job' })).toBeEnabled()
  })

  it('confirms Queue fix and sends only the requested issue resource', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const posts: { path: string; body: unknown }[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method === 'POST') posts.push({ path: String(input), body: JSON.parse(String(init.body)) })
      return backend.fetch(input, init)
    })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/issues?project_id=123']}><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Queue fix: issue #45' }))
    expect(screen.getByRole('dialog', { name: 'Confirm Queue fix' })).toBeInTheDocument()
    expect(posts).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Queue fix' }))

    await screen.findByRole('region', { name: 'Recorded action result' })
    expect(posts).toEqual([{ path: '/api/v1/jobs', body: { project_id: 123, resource_type: 'issue', resource_iid: 45 } }])
    expect((await client.jobs({ project_id: 123, resource_type: 'issue', resource_iid: 45 })).items).toHaveLength(1)
  })

  it('shows the fixed Banter project label instead of a picker when one project is configured', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const soleProjects: Schema<'ProjectList'> = {
      items: [{ id: 123, path: 'devops/scripts/banter', web_url: 'https://gitlab.example.test/devops/scripts/banter' }],
      observed_at: '2026-11-20T00:00:00Z',
    }
    const transport: typeof fetch = (input, init) => {
      const url = String(input)
      if (url === '/api/v1/projects') return Promise.resolve(Response.json(soleProjects))
      if (url.startsWith('/api/v1/projects/123/ready-issues?')) return Promise.resolve(Response.json(snapshot))
      return backend.fetch(input, init)
    }
    render(<MemoryRouter initialEntries={['/issues']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)

    expect(await screen.findByText('devops/scripts/banter')).toBeInTheDocument()
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument()
    expect(await screen.findByText('Ready parser issue')).toBeInTheDocument()
  })
})
