import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

it('shows a queued job model read-only before any usage telemetry exists', async () => {
  const backend = createFixtureBackend({ authenticated: true })
  const client = new MonitoringClient(backend.fetch)
  await client.session()
  const queued = await client.submit(client.createIntent({ kind: 'start', resource: {
    project_id: 123, resource_type: 'issue', resource_iid: 45, model: 'litellm/gpt-6.1-sol',
  } }))
  render(<MemoryRouter initialEntries={[`/jobs/${queued.job_id}`]}><App client={client} mode="fixtures" /></MemoryRouter>)
  const summary = await screen.findByRole('region', { name: 'Execution summary' })
  expect(within(summary).getByText('Fixing model')).toBeInTheDocument()
  expect(within(summary).getByText('litellm/gpt-6.1-sol')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Observed LLM usage & spend' })).not.toBeInTheDocument()
  expect(screen.queryByRole('combobox', { name: /Fixing model/ })).not.toBeInTheDocument()
})

it('shows the historical before/after default in its action without claiming a job started', async () => {
  const backend = createFixtureBackend({ authenticated: true })
  const client = new MonitoringClient(backend.fetch)
  await client.session()
  const settings = await client.modelSettings()
  const saved = await client.submit(client.createIntent({ kind: 'set_default_model', model: 'litellm/gpt-6.1-sol', revision: settings.revision }))
  render(<MemoryRouter initialEntries={[`/actions/${saved.action_id}`]}><App client={client} mode="fixtures" /></MemoryRouter>)
  const result = await screen.findByRole('region', { name: 'Recorded action result' })
  expect(result).toHaveTextContent('litellm/tencent-kimi-k3.1-pro')
  expect(result).toHaveTextContent('litellm/gpt-6.1-sol')
  expect(result).toHaveTextContent('no job was started')
})
