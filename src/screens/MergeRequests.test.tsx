import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import type { Schema } from '../api/types'
import userEvent from '@testing-library/user-event'

const snapshot = {
  items: [{
    project_id: 123, mr_iid: 72, title: 'Owned parser repair',
    source_branch: 'fix/parser', target_branch: 'main', source_sha: 'c'.repeat(40),
    pipeline_id: 902, pipeline_sha: 'c'.repeat(40), pipeline_status: 'failed', pipeline_current: true,
    updated_at: '2026-11-20T00:00:00Z', web_url: 'https://gitlab.example.test/demo/project/-/merge_requests/72',
    job: null, can_run: true, run_block_reason: null,
  }],
  page: 1, page_size: 10, next_page: null, owner_id: 7,
  availability: 'available', stale: false, reason: null,
  gitlab_observed_at: '2026-11-20T00:00:00Z', observed_at: '2026-11-20T00:00:00Z',
}

describe('owned merge requests', () => {
  it('shows the shared owned MR details and a deliberate Run / Retry control', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const transport: typeof fetch = (input, init) => String(input).startsWith('/api/v1/projects/123/merge-requests?')
      ? Promise.resolve(Response.json(snapshot)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/merge-requests?project_id=123']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    expect(await screen.findByText('Owned parser repair')).toBeInTheDocument()
    expect(screen.getByText('fix/parser')).toBeInTheDocument()
    expect(screen.getByText('main')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Queue fix: MR !72' })).toBeEnabled()
    expect(screen.queryByLabelText(/Target branch/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open MR !72 in GitLab' })).toHaveAttribute('href', snapshot.items[0].web_url)
  })

  it('keeps cancellation available for a fresh running job when only GitLab metadata is stale', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const detail: Schema<'JobDetail'> = await (await backend.fetch('/api/v1/jobs/10')).json()
    const staleSnapshot = { ...snapshot, stale: true, availability: 'cached',
      reason: 'GitLab metadata is stale.', items: [{ ...snapshot.items[0], mr_iid: 68,
        title: 'Running repair', job: detail.job, can_run: false, run_block_reason: 'Active work.' }] }
    const transport: typeof fetch = (input, init) => String(input).startsWith('/api/v1/projects/123/merge-requests?')
      ? Promise.resolve(Response.json(staleSnapshot)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/merge-requests?project_id=123']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    await screen.findByText('Running repair')
    expect(screen.getByRole('button', { name: 'Queue fix: MR !68' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel job' })).toBeEnabled()
  })

  it('offers issue and MR manual start and queues the requested issue resource', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const posts: { path: string; body: unknown }[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method === 'POST') posts.push({ path: String(input), body: JSON.parse(String(init.body)) })
      return backend.fetch(input, init)
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    const form = await screen.findByRole('region', { name: 'Manual start' })

    expect(screen.getByRole('option', { name: 'Issue' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Merge request' })).toBeInTheDocument()
    expect(screen.getByText(/Issues and MRs/)).toBeInTheDocument()

    expect(within(form).queryByLabelText('Target branch for manual start')).not.toBeInTheDocument()
    await user.selectOptions(within(form).getByLabelText('Project'), '123')
    await user.selectOptions(within(form).getByLabelText('Resource type'), 'issue')
    const branchSelect = within(form).getByLabelText('Target branch for manual start')
    expect(branchSelect).toHaveValue('main')
    await user.selectOptions(branchSelect, 'staging')
    await user.type(within(form).getByLabelText('Resource number (IID)'), '45')
    await user.click(screen.getByRole('button', { name: 'Review start' }))
    await user.click(screen.getByRole('button', { name: 'Queue work' }))

    await screen.findByRole('region', { name: 'Recorded action result' })
    expect(posts).toEqual([{ path: '/api/v1/jobs', body: { project_id: 123, resource_type: 'issue', resource_iid: 45, model: 'litellm/tencent-kimi-k3.1-pro', target_branch: 'staging' } }])
  })

  it('confirms a fresh MR retry and sends only its requested resource without resetting budget', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const posts: { path: string; body: unknown }[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method === 'POST') posts.push({ path: String(input), body: JSON.parse(String(init.body)) })
      return backend.fetch(input, init)
    })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/merge-requests?project_id=123']}><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('button', { name: 'Queue fix: MR !72' }))
    expect(screen.getByRole('dialog', { name: 'Confirm Queue fix' })).toBeInTheDocument()
    expect(posts).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Queue fix' }))

    await screen.findByRole('region', { name: 'Recorded action result' })
    expect(posts).toEqual([{ path: '/api/v1/jobs', body: { project_id: 123, resource_type: 'merge_request', resource_iid: 72, model: 'litellm/tencent-kimi-k3.1-pro' } }])
    expect((await client.budget(123, 72)).attempts_used).toBe(0)
    expect((await client.jobs({ project_id: 123, resource_type: 'merge_request', resource_iid: 72 })).items).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /enable|resume automation/i })).not.toBeInTheDocument()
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
      if (url.startsWith('/api/v1/projects/123/merge-requests?')) return Promise.resolve(Response.json(snapshot))
      return backend.fetch(input, init)
    }
    render(<MemoryRouter initialEntries={['/merge-requests']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)

    expect(await screen.findByText('devops/scripts/banter')).toBeInTheDocument()
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument()
    expect(await screen.findByText('Owned parser repair')).toBeInTheDocument()
  })

  it('surfaces the observed failure classification on owned MRs', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const reviewSnapshot = {
      ...snapshot,
      items: [{
        ...snapshot.items[0],
        failure_classification: 'review_failure',
        can_run: false,
        run_block_reason: 'Latest pipeline failed the review gate; review remediation is disabled.',
      }],
    }
    const transport: typeof fetch = (input, init) => String(input).startsWith('/api/v1/projects/123/merge-requests?')
      ? Promise.resolve(Response.json(reviewSnapshot)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/merge-requests?project_id=123']}>
      <App client={new MonitoringClient(transport)} mode="fixtures" />
    </MemoryRouter>)

    expect(await screen.findByText('review failure')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Queue fix: MR !72' })).toBeDisabled()
    expect(screen.getByText(/review remediation is disabled/)).toBeInTheDocument()
  })

  it('shows a pruned per-project selector and label when two projects are configured', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const projects: Schema<'ProjectList'> = {
      items: [
        { id: 123, path: 'devops/scripts/banter', web_url: 'https://gitlab.example.test/devops/scripts/banter' },
        { id: 7971, path: 'devops/scripts/radar', web_url: 'https://gitlab.example.test/devops/scripts/radar' },
      ],
      observed_at: '2026-11-20T00:00:00Z',
    }
    const radar = {
      ...snapshot,
      page_size: 10 as const,
      items: [{
        ...snapshot.items[0], project_id: 7971, mr_iid: 627, title: 'Radar owned MR',
        web_url: 'https://gitlab.example.test/devops/scripts/radar/-/merge_requests/627',
      }],
    }
    const transport: typeof fetch = (input, init) => {
      const url = String(input)
      if (url === '/api/v1/projects') return Promise.resolve(Response.json(projects))
      if (url.startsWith('/api/v1/projects/7971/merge-requests?')) return Promise.resolve(Response.json(radar))
      return backend.fetch(input, init)
    }
    render(<MemoryRouter initialEntries={['/merge-requests?project_id=7971']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)

    expect(await screen.findByText('Radar owned MR')).toBeInTheDocument()
    expect(screen.getByLabelText('Project')).toBeInTheDocument()
    expect(screen.getByText('devops/scripts/radar')).toBeInTheDocument()
    expect(screen.queryByText(/Banter project/)).not.toBeInTheDocument()
  })
})
