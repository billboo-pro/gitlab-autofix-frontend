import type { Schema } from '../api/types'

export function receiptFixtures(): Schema<'Receipt'>[] {
  const at = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString()
  return [
    { id: 'c6d7f6de-e857-4a87-a96b-b108c80b726c', received_at: at(95), event_type: 'Pipeline Hook', project_id: 123,
      resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 68 }, pipeline_id: 90, decision: 'accepted',
      reason_code: 'accepted', reason: 'Authenticated eligible event accepted for work.', job_id: 10 },
    { id: 'cb280796-a1b3-4d84-8c41-799df3a1e686', received_at: at(80), event_type: 'Pipeline Hook', project_id: 123,
      resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 68 }, pipeline_id: 90, decision: 'duplicate',
      reason_code: 'pipeline_already_claimed', reason: 'This delivery refers to the work already admitted for this pipeline.', job_id: 10 },
    { id: 'd10a1a12-0b37-4bde-aade-89aeb6f8f54f', received_at: at(50), event_type: 'Issue Hook', project_id: 456,
      resource: { project_id: 456, resource_type: 'issue', resource_iid: 1 }, pipeline_id: null, decision: 'ignored',
      reason_code: 'issue_not_ready', reason: 'No eligible became-ready transition was observed.', job_id: null },
  ]
}
