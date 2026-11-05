import { describe, expect, it } from 'vitest'
import { MonitoringClient } from './client'
import { createFixtureBackend } from '../fixtures/backend'

describe('idempotent control HTTP seam', () => {
  it('refuses another person\'s intent locally without sending a control request', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    let controls = 0
    const client = new MonitoringClient((input, init) => {
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') controls++
      return backend.fetch(input, init)
    })
    const first = await client.session()
    const intent = client.createIntent({ kind: 'start', resource: { project_id: 123, resource_type: 'issue', resource_iid: 45 } })
    expect(intent.principalId).toBe(first.operator?.id)
    await client.login({ username: 'invitee', password: 'fixture-invitee-password' })
    await expect(client.submit(intent)).rejects.toMatchObject({ status: 0, code: 'intent_principal_mismatch' })
    expect(controls).toBe(0)
  })

  it('does not treat a newly constructed B intent as authority to replay A\'s globally reserved key', async () => {
    const client = new MonitoringClient(createFixtureBackend({ authenticated: true }).fetch)
    const owner = await client.session()
    const firstIntent = client.createIntent({ kind: 'reset_budget', projectId: 123, mrId: 69 })
    const first = await client.submit(firstIntent)
    await client.login({ username: 'invitee', password: 'fixture-invitee-password' })
    await expect(client.submit(client.createIntent(firstIntent.spec, firstIntent.key)))
      .rejects.toMatchObject({ status: 409, code: 'idempotency_conflict' })
    const original = await client.action(first.action_id)
    expect(original.action.actor.id).toBe(owner.operator?.id)
    expect(original.action.replay_count).toBe(0)
  })

  it.each(['anonymous', 'stale'] as const)('cannot submit with %s authority and keeps the owner ID only for recovery', async (state) => {
    const backend = createFixtureBackend({ authenticated: true })
    let controls = 0
    const client = new MonitoringClient((input, init) => {
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') controls++
      return backend.fetch(input, init)
    })
    const owner = await client.session()
    const intent = client.createIntent({ kind: 'start', resource: { project_id: 123, resource_type: 'issue', resource_iid: 45 } })
    if (state === 'anonymous') { backend.revoke(); await client.session() }
    else { backend.setDisconnected(true); await client.session().catch(() => undefined) }
    await expect(client.submit(intent)).rejects.toMatchObject({ status: 0, code: 'principal_unavailable' })
    expect(client.getSessionSnapshot().lastPrincipalId).toBe(owner.operator?.id)
    expect(controls).toBe(0)
  })

  it('replays a committed start before busy guards and audits independent busy/key-conflicting intents without effects', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    const session = await client.session()
    const intent = client.createIntent({ kind: 'start', resource: { project_id: 123, resource_type: 'issue', resource_iid: 45 } })
    const first = await client.submit(intent)
    const replay = await client.submit(intent)
    expect(replay).toMatchObject({ action_id: first.action_id, job_id: first.job_id, replayed: true, result: first.result })
    await expect(client.submit(client.createIntent(intent.spec))).rejects.toMatchObject({ status: 409, code: 'target_busy', relatedJobIds: [first.job_id] })
    await expect(client.submit(client.createIntent({ kind: 'start', resource: { project_id: 123, resource_type: 'issue', resource_iid: 46 } }, intent.key)))
      .rejects.toMatchObject({ status: 409, code: 'idempotency_conflict' })
    expect((await client.jobs({ project_id: 123, resource_type: 'issue', resource_iid: 45 })).items).toHaveLength(1)
    expect((await client.actions({ kind: 'start', state: 'rejected' })).items).toHaveLength(2)
    const audit = await client.action(first.action_id)
    expect(audit.action.replay_count).toBe(1)
    expect(JSON.stringify(audit)).not.toContain(intent.key)
    expect(JSON.stringify(audit)).not.toContain(session.csrf_token)
  })

  it('replays a reset as its historical result rather than resetting a newly charged counter', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    const intent = client.createIntent({ kind: 'reset_budget', projectId: 123, mrId: 69 })
    const first = await client.submit(intent)
    expect(first.result).toMatchObject({ effect: 'budget_reset', attempts_before: 3, attempts_after: 0 })
    backend.setAttempts(123, 69, 2) // isolated fake worker charge, never real state
    const replay = await client.submit(intent)
    expect(replay.result).toEqual(first.result)
    expect(replay.replayed).toBe(true)
    expect((await client.budget(123, 69)).attempts_used).toBe(2)
    expect((await client.job(9)).job.outcome).toBe('needs_human')
  })

  it('guards resets against known active MR work and preserves the refused counter', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    await expect(client.submit(client.createIntent({ kind: 'reset_budget', projectId: 123, mrId: 68 }))).rejects.toMatchObject({ status: 409, code: 'target_busy' })
    expect((await client.budget(123, 68)).attempts_used).toBe(2)
    expect((await client.actions({ kind: 'reset_budget', state: 'rejected' })).items.length).toBeGreaterThan(0)
  })

  it('replays cancellation after a queued job finishes, but rejects a new terminal cancellation and retains publication', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    const intent = client.createIntent({ kind: 'cancel', jobId: 11 })
    const first = await client.submit(intent)
    expect((await client.job(11)).job.lifecycle).toBe('finished')
    expect((await client.submit(intent)).result).toEqual(first.result)
    await expect(client.submit(client.createIntent({ kind: 'cancel', jobId: 7 }))).rejects.toMatchObject({ status: 409, code: 'invalid_transition' })
    expect((await client.job(7)).publication.status).toBe('verified')
  })

  it('keeps the first seen time and all blockers/outcomes/evidence on repeated acknowledgment', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    const first = await client.submit(client.createIntent({ kind: 'acknowledge', jobId: 7 }))
    const second = await client.submit(client.createIntent({ kind: 'acknowledge', jobId: 7 }))
    expect(second.result.acknowledged_at).toBe(first.result.acknowledged_at)
    expect(second.result.effect).toBe('already_acknowledged')
    const detail = await client.job(7)
    expect(detail.job.attention).toMatchObject({ requires_human_review: true, acknowledged: true })
    expect(detail.job.outcome).toBe('canceled')
    expect(detail.publication.status).toBe('verified')
  })

  it('retains the original refused action and related-work references on matching retries', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    const intent = client.createIntent({ kind: 'reset_budget', projectId: 123, mrId: 68 })
    const first = await client.submit(intent).catch((error: unknown) => error)
    const second = await client.submit(intent).catch((error: unknown) => error)
    expect(second).toMatchObject({ actionId: (first as { actionId: string }).actionId, code: 'target_busy', relatedJobIds: [10] })
  })
})
