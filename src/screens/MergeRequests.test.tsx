import { render, screen } from '@testing-library/react'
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
    expect(screen.getByRole('button', { name: 'Run / Retry Autofix: MR !72' })).toBeEnabled()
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
    expect(screen.getByRole('button', { name: 'Run / Retry Autofix: MR !68' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel job' })).toBeEnabled()
  })

  it('does not offer deferred auto-issue work in the manual start form', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)

    await screen.findByRole('region', { name: 'Manual start' })

    expect(screen.queryByRole('option', { name: 'Issue' })).not.toBeInTheDocument()
    expect(screen.getByText(/MR repair only/)).toBeInTheDocument()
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
    await user.click(await screen.findByRole('button', { name: 'Run / Retry Autofix: MR !72' }))
    expect(screen.getByRole('dialog', { name: 'Confirm Run / Retry Autofix' })).toBeInTheDocument()
    expect(posts).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Queue Autofix' }))

    await screen.findByRole('region', { name: 'Recorded action result' })
    expect(posts).toEqual([{ path: '/api/v1/jobs', body: { project_id: 123, resource_type: 'merge_request', resource_iid: 72 } }])
    expect((await client.budget(123, 72)).attempts_used).toBe(0)
    expect((await client.jobs({ project_id: 123, resource_type: 'merge_request', resource_iid: 72 })).items).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /enable|resume automation/i })).not.toBeInTheDocument()
  })
})
