import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'

describe('MR-local attempt budget lookup', () => {
  it.each([[68, 'Reset blocked by known active work.'], [69, 'Reset available; the command rechecks guards.']])(
    'shows the backend reset affordance for MR !%i without guessing unrelated issue associations', async (mr, affordance) => {
      const backend = createFixtureBackend({ authenticated: true })
      render(<MemoryRouter initialEntries={[`/budgets?project_id=123&mr_iid=${mr}`]}><App client={new MonitoringClient(backend.fetch)} mode="fixtures" /></MemoryRouter>)
      expect(await screen.findByText(affordance)).toBeInTheDocument()
      expect(screen.getByText(/Zero local attempts does not prove that the MR exists/)).toBeInTheDocument()
      if (mr === 68) expect(screen.getByRole('link', { name: 'Job #10' })).toBeInTheDocument()
    },
  )
})
