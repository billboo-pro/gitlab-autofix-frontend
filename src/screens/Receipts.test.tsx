import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

describe('webhook intake history', () => {
  it('explains duplicate receipts using returned metadata and immutable related-job links', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const paths: string[] = []
    const transport: typeof fetch = (input, init) => {
      paths.push(new URL(String(input), 'http://localhost:5173').pathname)
      return backend.fetch(input, init)
    }
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/receipts']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    const table = await screen.findByRole('table', { name: 'Webhook receipt history' })
    const row = within(table).getByText('duplicate').closest('tr')!
    expect(within(row).getByRole('link', { name: 'Job #10' })).toHaveAttribute('href', '/jobs/10')
    await user.click(within(row).getByText('Details'))
    expect(within(row).getByText('pipeline_already_claimed')).toBeInTheDocument()
    expect(screen.getByText(/not total public traffic or attack history/)).toBeInTheDocument()
    expect(paths.filter((path) => path.includes('webhook-receipts')).every((path) => path === '/api/v1/webhook-receipts')).toBe(true)
  })
})
