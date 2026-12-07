import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

it('saves the shared default only after confirmation, including while automation is held', async () => {
  const backend = createFixtureBackend({ authenticated: true, automationState: 'held' })
  const writes: { path: string; body: unknown }[] = []
  const client = new MonitoringClient((input, init) => {
    if (init?.method && init.method !== 'GET') writes.push({ path: String(input), body: JSON.parse(String(init.body)) })
    return backend.fetch(input, init)
  })
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/settings']}><App client={client} mode="fixtures" /></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument()
  const input = await screen.findByRole('combobox', { name: 'Default fixing model' })
  expect(input).toHaveValue('Kimi K3.1 Pro — litellm/tencent-kimi-k3.1-pro')
  await user.click(input)
  await user.type(input, 'sol')
  await user.click(screen.getByRole('option', { name: /GPT 6.1 Sol/ }))
  expect(writes).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Save default' }))
  const dialog = screen.getByRole('dialog', { name: 'Confirm default fixing model' })
  expect(within(dialog).getByRole('button', { name: 'Save default' })).toBeEnabled()
  await user.click(within(dialog).getByRole('button', { name: 'Save default' }))
  await screen.findByText(/Shared default saved for new work only/)
  expect(writes).toEqual([{ path: '/api/v1/settings/default-model', body: { model: 'litellm/gpt-6.1-sol', revision: 1 } }])
  expect((await client.modelSettings()).default_model).toBe('litellm/gpt-6.1-sol')
  expect((await client.health()).automation.state).toBe('held')
})

it('preserves an unsaved choice when the shared default changes externally', async () => {
  const backend = createFixtureBackend({ authenticated: true })
  const client = new MonitoringClient(backend.fetch)
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/settings']}><App client={client} mode="fixtures" /></MemoryRouter>)
  const input = await screen.findByRole('combobox', { name: 'Default fixing model' })
  await user.click(input)
  await user.type(input, 'sol')
  await user.click(screen.getByRole('option', { name: /GPT 6.1 Sol/ }))
  const current = await client.modelSettings()
  await act(async () => {
    await client.submit(client.createIntent({ kind: 'set_default_model', model: 'litellm/tencent-minimax-m3.1-flash', revision: current.revision }))
    window.dispatchEvent(new Event('online'))
  })
  await screen.findByText(/The shared default changed while you were editing/)
  expect(input).toHaveValue('GPT 6.1 Sol — litellm/gpt-6.1-sol')
  await user.click(screen.getByRole('button', { name: 'Reload saved default' }))
  expect(input).toHaveValue('MiniMax M3.1 Flash — litellm/tencent-minimax-m3.1-flash')
})
