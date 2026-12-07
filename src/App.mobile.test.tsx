import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'
import { MonitoringClient } from './api/client'
import { createFixtureBackend } from './fixtures/backend'
import { stubViewport } from './test/viewport'

describe('phone primary-navigation seam', () => {
  it('mounts one eight-destination navigation without the desktop sidebar', async () => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Overview', level: 1 })
    const navigation = screen.getByRole('navigation', { name: 'Primary' })
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(within(navigation).getAllByRole('link').map((link) => link.textContent)).toEqual(['Overview', 'Issues', 'Owned MRs', 'Jobs', 'Budgets', 'Receipts', 'Actions', 'Settings'])
    expect(within(navigation).getByRole('link', { name: 'Overview', current: 'page' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.getByText(/^Build /)).toBeInTheDocument()
  })

  it('keeps every destination one tap away with one announced active page', async () => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    const user = userEvent.setup()
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Overview', level: 1 })
    for (const destination of ['Jobs', 'Budgets', 'Receipts', 'Actions', 'Overview']) {
      const navigation = screen.getByRole('navigation', { name: 'Primary' })
      await user.click(within(navigation).getByRole('link', { name: destination }))
      await screen.findByRole('heading', { name: destination, level: 1 })
      expect(within(navigation).getByRole('link', { name: destination, current: 'page' })).toBeInTheDocument()
      expect(within(navigation).getAllByRole('link', { current: 'page' })).toHaveLength(1)
    }
  })

  it('replaces the navigation and job representation on resize without resetting filters', async () => {
    const viewport = stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('list', { name: 'Job history' })
    await user.selectOptions(screen.getByLabelText('Lifecycle'), 'finished')
    act(() => { viewport.setWide(true) })
    const sidebar = screen.getByRole('complementary')
    expect(within(sidebar).getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getByRole('table', { name: 'Job history' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Job history' })).not.toBeInTheDocument()
    act(() => { viewport.setWide(false) })
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getByRole('list', { name: 'Job history' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Lifecycle')).toHaveValue('finished')
    expect(screen.getByRole('link', { name: 'Jobs', current: 'page' })).toBeInTheDocument()
  })

  it('keeps Jobs active on a phone job-detail route and removes navigation on logout', async () => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Job #7', level: 1 })
    expect(screen.getByRole('link', { name: 'Jobs', current: 'page' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    await screen.findByRole('heading', { name: 'Sign in to Autofix' })
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})
