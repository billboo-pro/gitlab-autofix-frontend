import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

it.each([
  { path: '/issues?project_id=123', context: 'issue #45', resource_type: 'issue', iid: 45 },
  { path: '/merge-requests?project_id=123', context: 'MR !72', resource_type: 'merge_request', iid: 72 },
])('queues the selected model beside Queue fix on $path', async ({ path, context, resource_type, iid }) => {
  const backend = createFixtureBackend({ authenticated: true })
  const posts: unknown[] = []
  const client = new MonitoringClient((input, init) => {
    if (String(input) === '/api/v1/jobs' && init?.method === 'POST') posts.push(JSON.parse(String(init.body)))
    return backend.fetch(input, init)
  })
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={[path]}><App client={client} mode="fixtures" /></MemoryRouter>)
  const model = await screen.findByRole('combobox', { name: `Fixing model for ${context}` })
  expect(model).toHaveValue('Kimi K3.1 Pro — litellm/tencent-kimi-k3.1-pro')
  await user.click(model)
  await user.type(model, 'sol')
  await user.click(screen.getByRole('option', { name: /GPT 6.1 Sol/ }))
  await user.click(screen.getByRole('button', { name: `Queue fix: ${context}` }))
  const dialog = screen.getByRole('dialog', { name: 'Confirm Queue fix' })
  expect(dialog).toHaveTextContent('litellm/gpt-6.1-sol')
  expect(posts).toHaveLength(0)
  await user.click(within(dialog).getByRole('button', { name: 'Queue fix' }))
  await screen.findByRole('region', { name: 'Recorded action result' })
  expect(posts).toEqual([{ project_id: 123, resource_type, resource_iid: iid, model: 'litellm/gpt-6.1-sol', ...(resource_type === 'issue' ? { target_branch: 'main' } : {}) }])
})

it('uses the same fixing-model selector on Overview manual start', async () => {
  const backend = createFixtureBackend({ authenticated: true })
  const posts: unknown[] = []
  const client = new MonitoringClient((input, init) => {
    if (String(input) === '/api/v1/jobs' && init?.method === 'POST') posts.push(JSON.parse(String(init.body)))
    return backend.fetch(input, init)
  })
  const user = userEvent.setup()
  render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Overview', level: 1 })
  await user.selectOptions(screen.getByLabelText('Project'), '123')
  await user.selectOptions(screen.getByLabelText('Resource type'), 'issue')
  await user.type(screen.getByLabelText('Resource number (IID)'), '45')
  const model = screen.getByRole('combobox', { name: 'Fixing model for manual start' })
  await user.click(model)
  await user.type(model, 'sol')
  await user.click(screen.getByRole('option', { name: /GPT 6.1 Sol/ }))
  await user.click(screen.getByRole('button', { name: 'Review start' }))
  const dialog = screen.getByRole('dialog', { name: 'Confirm manual start' })
  expect(dialog).toHaveTextContent('litellm/gpt-6.1-sol')
  await user.click(within(dialog).getByRole('button', { name: 'Queue work' }))
  await screen.findByRole('region', { name: 'Recorded action result' })
  expect(posts).toEqual([{ project_id: 123, resource_type: 'issue', resource_iid: 45, model: 'litellm/gpt-6.1-sol', target_branch: 'main' }])
})

it('keeps the displayed default frozen while a queue confirmation is open', async () => {
  const backend = createFixtureBackend({ authenticated: true })
  const posts: unknown[] = []
  const client = new MonitoringClient((input, init) => {
    if (String(input) === '/api/v1/jobs' && init?.method === 'POST') posts.push(JSON.parse(String(init.body)))
    return backend.fetch(input, init)
  })
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/issues?project_id=123']}><App client={client} mode="fixtures" /></MemoryRouter>)
  await user.click(await screen.findByRole('button', { name: 'Queue fix: issue #45' }))
  const dialog = screen.getByRole('dialog', { name: 'Confirm Queue fix' })
  const preferences = await client.modelSettings()
  await act(async () => {
    await client.submit(client.createIntent({ kind: 'set_default_model', model: 'litellm/gpt-6.1-sol', revision: preferences.revision }))
    window.dispatchEvent(new Event('online'))
  })
  expect(dialog).toHaveTextContent('litellm/tencent-kimi-k3.1-pro')
  await user.click(within(dialog).getByRole('button', { name: 'Queue fix' }))
  await screen.findByRole('region', { name: 'Recorded action result' })
  expect(posts).toEqual([{ project_id: 123, resource_type: 'issue', resource_iid: 45, model: 'litellm/tencent-kimi-k3.1-pro', target_branch: 'main' }])
})
