import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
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

  it('reports verified review-remediation delivery as external review pending without claiming reviewer acceptance', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const baseDetail: Schema<'JobDetail'> = await (await backend.fetch('/api/v1/jobs/7')).json()
    const reviewPending: Schema<'JobDetail'> = {
      ...baseDetail,
      job: { ...baseDetail.job, outcome: 'published', external_review_pending: true },
      publication: { ...baseDetail.publication, status: 'verified', external_review_pending: true },
    }
    const transport: typeof fetch = (input, init) => String(input) === '/api/v1/jobs/7'
      ? Promise.resolve(Response.json(reviewPending)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Job #7', level: 1 })).toBeInTheDocument()
    expect(screen.getAllByText(/Worker delivery verified — external review pending/).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Pending — re-run reviewer on delivered head')).toBeInTheDocument()
    expect(screen.queryByText('Done — Required Checks passed and worker publication verified')).not.toBeInTheDocument()
  })

  it('displays observed LLM usage and spend without treating missing pricing as $0.00', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const baseDetail: Schema<'JobDetail'> = await (await backend.fetch('/api/v1/jobs/7')).json()
    const withUsage: Schema<'JobDetail'> = {
      ...baseDetail,
      job: {
        ...baseDetail.job,
        usage: {
          steps_used: 66,
          tokens_input: 12000,
          tokens_output: 18000,
          tokens_reasoning: 5000,
          tokens_cache_read: 4200000,
          tokens_cache_write: 250000,
          peak_step_input_tokens: 203238,
          estimated_cost_usd: 3.1577,
          cost_status: 'observed',
          model: 'litellm/tencent-kimi-k3.1-pro',
          duration_seconds: 1420.5,
        },
      },
    }
    const transport: typeof fetch = (input, init) => String(input) === '/api/v1/jobs/7'
      ? Promise.resolve(Response.json(withUsage)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)

    const usageRegion = await screen.findByRole('region', { name: 'Observed LLM usage & spend' })
    expect(within(usageRegion).getByText('$3.16')).toBeInTheDocument()
    expect(within(usageRegion).getByText('66')).toBeInTheDocument()
    expect(within(usageRegion).getByText('23m 41s')).toBeInTheDocument()
    expect(within(usageRegion).getByText('litellm/tencent-kimi-k3.1-pro')).toBeInTheDocument()
  })

  it('shows the $0 LLM replay control only when can_replay is true', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const baseDetail: Schema<'JobDetail'> = await (await backend.fetch('/api/v1/jobs/7')).json()
    const replayable: Schema<'JobDetail'> = {
      ...baseDetail,
      job: { ...baseDetail.job, outcome: 'needs_human', can_replay: true },
    }
    const transport: typeof fetch = (input, init) => String(input) === '/api/v1/jobs/7'
      ? Promise.resolve(Response.json(replayable)) : backend.fetch(input, init)
    render(<MemoryRouter initialEntries={['/jobs/7']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)

    expect(await screen.findByRole('button', { name: 'Replay candidate ($0 LLM)' })).toBeInTheDocument()
  })
})
