import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

describe('independent job evidence', () => {
  it('keeps verified publication and passed checks visible on a canceled job without claiming issue acceptance', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Job #7', level: 1 })).toBeInTheDocument()
    const publication = await screen.findByRole('region', { name: 'Publication evidence' })
    const verification = screen.getByRole('region', { name: 'Worker verification' })
    expect(screen.getByText('canceled')).toBeInTheDocument()
    expect(within(publication).getByText('verified')).toBeInTheDocument()
    expect(within(publication).getByText('unknown')).toBeInTheDocument()
    expect(within(verification).getAllByText('passed').length).toBeGreaterThan(0)
    expect(screen.getByText(/Full issue acceptance is not established/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Unverified agent claim' })).toBeInTheDocument()
    expect(screen.getByText(/Cancellation is not rollback/)).toBeInTheDocument()
    expect(screen.getByText('Canceled — not a publication rollback')).toBeInTheDocument()
  })

  it('explicitly represents missing legacy context, reports, verification, publication and logs', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter initialEntries={['/jobs/4']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    expect(await screen.findByText(/Observed GitLab context was not recorded/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Execution report' })).getByText(/Not recorded — legacy evidence unavailable/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Worker verification' })).getByText('unknown')).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Incremental logs' })).findByText(/Not recorded — legacy evidence unavailable/)).toBeInTheDocument()
    expect(screen.queryByText('failed', { exact: true })).not.toBeInTheDocument()
  })
})
