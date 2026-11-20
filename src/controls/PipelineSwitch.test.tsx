import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

describe('pipeline automation switch', () => {
  it('shows a separate pipeline switch without offering global activation', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)

    const control = await screen.findByRole('switch', { name: 'Autofix failed pipelines' })

    expect(control).toBeChecked()
    expect(control).toBeEnabled()
    expect(screen.queryByRole('button', { name: /enable global|resume automation/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Turning Off cancels queued and running MR-autofix work/)).toBeInTheDocument()
  })

  it('confirms Off, shows stopping and leaves the owned MR list read-only', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const posts: string[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method === 'POST') posts.push(String(input))
      return backend.fetch(input, init)
    })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/merge-requests?project_id=123']}>
      <App client={client} mode="fixtures" />
    </MemoryRouter>)
    await screen.findByText('Owned parser repair')
    await user.click(screen.getByRole('switch', { name: 'Autofix failed pipelines' }))
    expect(screen.getByRole('dialog', { name: 'Turn pipeline Autofix Off' })).toBeInTheDocument()
    expect(posts).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Turn Off and stop MR agents' }))

    await waitFor(() => expect(screen.getByRole('switch', { name: 'Autofix failed pipelines' })).not.toBeChecked())
    expect(screen.getByRole('switch', { name: 'Autofix failed pipelines' })).toBeDisabled()
    expect(screen.getByText(/Stopping MR agents/)).toBeInTheDocument()
    expect(screen.getByText('Owned parser repair')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Run / Retry Autofix: MR !72' })).toBeDisabled()
    expect((await client.job(10)).job.cancel_requested).toBe(true)
    expect(posts).toEqual(['/api/v1/automation/pipeline-switch'])
  })

  it('arms future work after confirmed cleanup without resuming closed jobs', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const requests: string[] = []
    const client = new MonitoringClient((input, init) => {
      if (init?.method === 'POST') requests.push(String(input))
      return backend.fetch(input, init)
    })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={client} mode="fixtures" /></MemoryRouter>)
    await user.click(await screen.findByRole('switch', { name: 'Autofix failed pipelines' }))
    await user.click(screen.getByRole('button', { name: 'Turn Off and stop MR agents' }))
    await screen.findByText(/Stopping MR agents/)
    backend.finishPipelineCancellation()
    await act(async () => { window.dispatchEvent(new Event('online')) })

    await waitFor(() => expect(screen.getByRole('switch', { name: 'Autofix failed pipelines' })).toBeEnabled())
    await user.click(screen.getByRole('switch', { name: 'Autofix failed pipelines' }))
    await user.click(screen.getByRole('button', { name: 'Arm future pipeline work' }))

    await waitFor(() => expect(screen.getByRole('switch', { name: 'Autofix failed pipelines' })).toBeChecked())
    expect((await client.job(10)).job.outcome).toBe('canceled')
    expect(requests).toEqual(['/api/v1/automation/pipeline-switch', '/api/v1/automation/pipeline-switch'])
  })
})
