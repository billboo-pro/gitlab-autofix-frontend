import type { Schema } from '../api/types'

export function actionFixtures(): Schema<'Action'>[] {
  const at = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString()
  const empty: Schema<'ActionResult'> = { effect: 'unknown', job_id: null, attempts_before: null, attempts_after: null,
    acknowledged_at: null, reason_code: null, message: '', applied_at: null }
  const actor: Schema<'Actor'> = { kind: 'dashboard_operator', id: 'c19c9ac6-9a85-4424-b828-ea3fceab0e8f', label: 'operator' }
  return [
    { id: 'd32bd894-dfa2-4c1d-897d-9e643f518711', kind: 'start', state: 'applied', actor,
      requested_resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 67 }, job_id: 7,
      requested_at: '2026-10-31T12:00:00Z', finished_at: '2026-10-31T12:00:00Z', replay_count: 0,
      result: { ...empty, effect: 'queued', job_id: 7, message: 'Work queued; execution admission remains pending.', applied_at: '2026-10-31T12:00:00Z' } },
    { id: 'a342d912-f567-4d30-ab24-d329fdbec3d1', kind: 'reset_budget', state: 'rejected',
      actor: { kind: 'local_cli', id: null, label: 'backend host CLI' },
      requested_resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 68 }, job_id: null,
      requested_at: at(1200), finished_at: at(1200), replay_count: 0,
      result: { ...empty, effect: 'rejected', reason_code: 'target_busy', message: 'Known active work prevents this budget reset. No counter changed.' } },
    { id: 'b0a26da7-ab6c-4df1-b11a-154923a05de0', kind: 'start', state: 'interrupted', actor,
      requested_resource: { project_id: 123, resource_type: 'issue', resource_iid: 45 }, job_id: null,
      requested_at: at(1800), finished_at: at(1700), replay_count: 0,
      result: { ...empty, effect: 'interrupted', reason_code: 'control_interrupted', message: 'Processing stopped before the effect or refusal committed. No automatic replay.' } },
  ]
}
