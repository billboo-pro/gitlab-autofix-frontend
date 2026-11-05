import { describe, expect, it } from 'vitest'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import { LogFollower } from './log-follower'

describe('discarded log buffers', () => {
  it('clears a completed stream rather than reusing its previous cached text', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let nextText = 'A cached completed log'
    const client = new MonitoringClient(async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input).startsWith('/api/v1/jobs/7/logs')) return Response.json({ ...await response.json(), text: nextText })
      return response
    })
    await client.session()
    const reader = new LogFollower(client, 7, 'tail')
    expect((await reader.read(new AbortController().signal)).displayText).toBe('A cached completed log')
    reader.clear()
    nextText = 'A new explicit stream read'
    expect((await reader.read(new AbortController().signal)).displayText).toBe('A new explicit stream read')
  })
})
