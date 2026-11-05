import { describe, expect, it } from 'vitest'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from './backend'

describe('individual simulated dashboard accounts', () => {
  it('signs in two operators with distinct stable IDs and fresh CSRF', async () => {
    const client = new MonitoringClient(createFixtureBackend({ authenticated: true }).fetch)
    const first = await client.session()
    const second = await client.login({ username: 'invitee', password: 'fixture-invitee-password' })
    expect(second.operator?.username).toBe('invitee')
    expect(second.operator?.id).not.toBe(first.operator?.id)
    expect(second.csrf_token).not.toBe(first.csrf_token)
    const owner = await client.login({ username: 'operator', password: 'fixture-only-password' })
    expect(owner.operator?.id).toBe(first.operator?.id)
  })
})
