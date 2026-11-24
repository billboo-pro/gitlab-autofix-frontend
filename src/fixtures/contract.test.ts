import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import { describe, expect, it } from 'vitest'
import contract from '../../docs/v2-monitoring-openapi.json'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend, fixtureCredentials } from './backend'

const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)
ajv.addFormat('int64', { type: 'number', validate: Number.isInteger })
ajv.addSchema(contract, 'urn:autofix:contract')

function assertSchema(name: keyof typeof contract.components.schemas, value: unknown) {
  const validate = ajv.getSchema(`urn:autofix:contract#/components/schemas/${name}`)!
  expect(validate(value), JSON.stringify(validate.errors)).toBe(true)
}

describe('authoritative HTTP fixture schemas', () => {
  it('validates anonymous/rotated login and operational responses independently of frontend types', async () => {
    const backend = createFixtureBackend()
    const client = new MonitoringClient(backend.fetch)
    assertSchema('SessionState', await client.session())
    assertSchema('AuthenticatedSession', await client.login(fixtureCredentials))
    assertSchema('Overview', await client.overview())
    assertSchema('Health', await client.health())
    assertSchema('JobPage', await client.jobs())
    assertSchema('ProjectList', await client.projects())
    assertSchema('OwnedMergeRequestPage', await client.ownedMergeRequests(123))
    assertSchema('ReadyIssuePage', await client.readyIssues(123))
    for (const id of [4, 7, 9, 10, 11]) {
      assertSchema('JobDetail', await client.job(id))
      assertSchema('LogChunk', await client.logs(id))
      assertSchema('ArtifactPage', await client.artifacts(id))
    }
    assertSchema('AttemptBudget', await client.budget(123, 68))
    assertSchema('ReceiptPage', await client.receipts())
    assertSchema('ActionPage', await client.actions())
    assertSchema('ActionDetail', await client.action('d32bd894-dfa2-4c1d-897d-9e643f518711'))
  })

  it('retains the contract canceled-job/verified-publication counterexample', () => {
    const example = contract.components.schemas.JobDetail.examples[0]
    assertSchema('JobDetail', example)
    expect(example.job.outcome).toBe('canceled')
    expect(example.publication.status).toBe('verified')
    expect(example.verification.status).toBe('passed')
  })

  it('validates control receipts, post-control job projections and the safe audit payloads', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const client = new MonitoringClient(backend.fetch)
    await client.session()
    for (const spec of [
      { kind: 'start' as const, resource: { project_id: 123, resource_type: 'issue' as const, resource_iid: 45 } },
      { kind: 'cancel' as const, jobId: 11 },
      { kind: 'acknowledge' as const, jobId: 7 },
      { kind: 'reset_budget' as const, projectId: 123, mrId: 69 },
    ]) {
      const receipt = await client.submit(client.createIntent(spec))
      assertSchema('ControlReceipt', receipt)
      assertSchema('ActionDetail', await client.action(receipt.action_id))
      if (receipt.job_id) assertSchema('JobDetail', await client.job(receipt.job_id))
    }
    assertSchema('JobPage', await client.jobs())
    assertSchema('ActionPage', await client.actions())
  })
})
