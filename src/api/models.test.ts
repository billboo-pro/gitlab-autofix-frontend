import { describe, expect, it } from 'vitest'
import { MonitoringClient } from './client'
import { createFixtureBackend } from '../fixtures/backend'
import type { Schema } from './types'

const KIMI = 'litellm/tencent-kimi-k3.1-pro'
const SOL = 'litellm/gpt-6.1-sol'

describe('fixing-model control interface', () => {
  it('freezes a concrete model into the queue intent and preserves it through submission', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const posts: unknown[] = []
    const client = new MonitoringClient((input, init) => {
      if (String(input) === '/api/v1/jobs' && init?.method === 'POST') posts.push(JSON.parse(String(init.body)))
      return backend.fetch(input, init)
    })
    await client.session()
    const resource: Schema<'StartInput'> = { project_id: 123, resource_type: 'issue', resource_iid: 45, model: SOL }
    const intent = client.createIntent({ kind: 'start', resource })
    resource.model = KIMI

    const receipt = await client.submit(intent)

    expect(posts).toEqual([{ project_id: 123, resource_type: 'issue', resource_iid: 45, model: SOL }])
    expect((await client.job(receipt.job_id!)).job.model_selection?.model).toBe(SOL)
  })

  it('reads the catalog and saves one shared revision-checked default without queueing work', async () => {
    const backend = createFixtureBackend({ authenticated: true, automationState: 'held' })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    expect((await client.models()).items.some((model) => model.model === SOL)).toBe(true)
    const before = await client.modelSettings()
    const intent = client.createIntent({ kind: 'set_default_model', model: SOL, revision: before.revision })

    const saved = await client.submit(intent)

    expect(saved.job_id).toBeNull()
    expect((await client.modelSettings()).default_model).toBe(SOL)
    const second = new MonitoringClient(backend.fetch)
    await second.session()
    await second.login({ username: 'invitee', password: 'fixture-invitee-password' })
    expect((await second.modelSettings()).default_model).toBe(SOL)
    const stale = second.createIntent({ kind: 'set_default_model', model: KIMI, revision: before.revision })
    await expect(second.submit(stale)).rejects.toMatchObject({ code: 'settings_revision_conflict' })
    expect((await second.health()).automation.state).toBe('held')
    expect((await second.jobs()).items).toHaveLength(5)
  })
})
