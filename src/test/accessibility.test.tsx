import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axe from 'axe-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import { stubViewport } from './viewport'

// These two rules require real CSS/canvas layout. Full browser checks cover them.
const rules = { 'color-contrast': { enabled: false }, 'link-in-text-block': { enabled: false } }
beforeEach(() => {
  // JSDOM has no canvas implementation; return unsupported rather than emit noise.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

describe('accessible rendered dashboard seams', () => {
  it.each([
    ['/', 'Overview'], ['/issues?project_id=123', 'Ready issues'], ['/jobs', 'Jobs'], ['/jobs/7', 'Job #7'], ['/jobs/4', 'Job #4'],
    ['/budgets?project_id=123&mr_iid=69', 'Budgets'], ['/receipts', 'Receipts'], ['/actions', 'Actions'],
    ['/actions/d32bd894-dfa2-4c1d-897d-9e643f518711', 'Action d32bd894'],
  ])('has no automated semantic accessibility violations on %s', async (route, heading) => {
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter initialEntries={[route]}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { level: 1, name: heading })
    const result = await axe.run(document.body, { rules })
    expect(result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([])
  }, 10000)

  it('labels anonymous login fields and recovery limits accessibly', async () => {
    const backend = createFixtureBackend()
    render(<MemoryRouter><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Sign in to Autofix' })
    const result = await axe.run(document.body, { rules })
    expect(result.violations.map((violation) => violation.id)).toEqual([])
  }, 10000)

  it.each([['/', 'Overview'], ['/jobs', 'Jobs']] as const)('has no automated semantic violations in phone navigation and cards on %s', async (route, heading) => {
    stubViewport(false)
    const backend = createFixtureBackend({ authenticated: true })
    render(<MemoryRouter initialEntries={[route]}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
    await screen.findByRole('heading', { level: 1, name: heading })
    await screen.findByRole('list', { name: route === '/' ? 'Unseen attention jobs' : 'Job history' })
    const result = await axe.run(document.body, { rules })
    expect(result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([])
  }, 10000)
})
