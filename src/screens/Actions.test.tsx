import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

describe('operator action audit', () => {
  it('keeps a historical queued action result distinct from its now-canceled job', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/actions']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    const table = await screen.findByRole('table', { name: 'Operator action history' })
    await user.click(within(table).getByRole('link', { name: 'Action d32bd894' }))
    const result = await screen.findByRole('region', { name: 'Recorded action result' })
    expect(within(result).getByText('queued')).toBeInTheDocument()
    expect(screen.getByText(/Queuing or requesting cancellation is not job completion/)).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Linked job' })).findByText('canceled')).toBeInTheDocument()
  })

  it('shows interrupted actions as requiring a new deliberate request, not automatic replay', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter initialEntries={['/actions/b0a26da7-ab6c-4df1-b11a-154923a05de0']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByText(/A new deliberate request with a new key is required/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /resume|restart/i })).not.toBeInTheDocument()
  })
})
