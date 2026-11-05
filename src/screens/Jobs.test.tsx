import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
import { createFixtureBackend } from '../fixtures/backend'

describe('cursor-filtered job history', () => {
  it('passes opaque cursors unchanged and starts at newest results when filters change', async () => {
    const backend = createFixtureBackend({ authenticated: true, pageSize: 2 })
    const requests: URL[] = []
    let firstCursor: string | null = null
    const transport: typeof fetch = async (input, init) => {
      const url = new URL(String(input), 'http://localhost:5173')
      const response = await backend.fetch(input, init)
      if (url.pathname === '/api/v1/jobs') {
        requests.push(url)
        if (requests.length === 1) firstCursor = ((await response.clone().json()) as Schema<'JobPage'>).next_cursor
      }
      return response
    }
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/jobs']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>)
    const history = await screen.findByRole('table', { name: 'Job history' })
    expect(within(history).getByRole('link', { name: 'Job #11' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Older' }))
    expect(await screen.findByRole('link', { name: 'Job #9' })).toBeInTheDocument()
    expect(requests.at(-1)!.searchParams.get('cursor')).toBe(firstCursor)
    expect(firstCursor).toContain('/&?=')
    await user.selectOptions(screen.getByLabelText('Lifecycle'), 'finished')
    await user.click(screen.getByRole('button', { name: 'Apply filters' }))
    expect(await screen.findByRole('button', { name: 'Newest' })).toBeDisabled()
    expect(requests.at(-1)!.searchParams.get('lifecycle')).toBe('finished')
    expect(requests.at(-1)!.searchParams.has('cursor')).toBe(false)
    expect(await screen.findByRole('link', { name: 'Job #7' })).toBeInTheDocument()
  })
})
