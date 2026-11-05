import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
import { createFixtureBackend, fixtureError } from '../fixtures/backend'

describe('incremental log reads', () => {
  it('continues with an opaque cursor, clears changed generations and explicitly shows capped capture', async () => {
    vi.useFakeTimers()
    const backend = createFixtureBackend({ authenticated: true })
    const reads: URL[] = []
    const opaque = 'opaque-log-continuation/&?='
    const transport: typeof fetch = async (input, init) => {
      const url = new URL(String(input), 'http://localhost:5173')
      if (url.pathname === '/api/v1/jobs/10/logs') {
        reads.push(url)
        if (reads.length === 2) return fixtureError(409, 'log_generation_changed', 'Log generation changed; restart with an initial position.')
        const chunk: Schema<'LogChunk'> = { availability: 'available', capture_state: reads.length === 1 ? 'capturing' : 'capped',
          text: reads.length === 1 ? 'OLD-GENERATION\n<script>untrusted text</script>\n' : 'NEW-GENERATION-ONLY\n',
          next_cursor: opaque, generation: reads.length === 1 ? 'one' : 'two', truncated_before: false,
          last_output_at: '2026-11-01T12:00:00Z', expires_at: null, observed_at: '2026-11-01T12:00:00Z' }
        return Response.json(chunk)
      }
      return backend.fetch(input, init)
    }
    await act(async () => { render(<MemoryRouter initialEntries={['/jobs/10']}><App client={new MonitoringClient(transport)} mode="fixtures" /></MemoryRouter>) })
    expect(screen.getByLabelText('Job log text')).toHaveTextContent('OLD-GENERATION')
    expect(document.querySelector('script')).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    expect(reads[1].searchParams.get('cursor')).toBe(opaque)
    expect(reads[1].searchParams.has('position')).toBe(false)
    expect(screen.queryByText(/OLD-GENERATION/, { selector: 'pre' })).not.toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    expect(reads[2].searchParams.get('position')).toBe('tail')
    expect(reads[2].searchParams.has('cursor')).toBe(false)
    expect(screen.getByLabelText('Job log text')).toHaveTextContent('NEW-GENERATION-ONLY')
    expect(screen.getByLabelText('Job log text')).not.toHaveTextContent('OLD-GENERATION')
    expect(screen.getByText(/Capture capped/)).toBeInTheDocument()
    expect(screen.getByText(/previous displayed stream was cleared/)).toBeInTheDocument()
  })
})
