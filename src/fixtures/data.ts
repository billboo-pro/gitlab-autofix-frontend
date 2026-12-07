import contract from '../../docs/v2-monitoring-openapi.json'
import type { Schema } from '../api/types'

// The canceled/verified publication example is retained verbatim as a counterexample.
const canceled = contract.components.schemas.JobDetail.examples[0] as Schema<'JobDetail'>

export function createJobFixtures(): Map<number, Schema<'JobDetail'>> {
  const at = (secondsAgo: number) => new Date(Date.now() - secondsAgo * 1000).toISOString()
  const emptyReport: Schema<'Report'> = {
    availability: 'pending', diagnosis: null, discussion_summary: null,
    attempted_solutions: [], changes: [], limitations: [], agent_claim: null,
  }
  const emptyVerification: Schema<'Verification'> = {
    availability: 'pending', status: 'pending', candidate_revision: null, checks: [],
    total_checks: 0, checks_truncated: false, limitations: [],
  }
  const emptyPublication: Schema<'Publication'> = {
    availability: 'pending', status: 'not_attempted', method: 'unknown', push_verified: null,
    merge_request_verified: null, commit_sha: null, branch: null, merge_request: null, web_url: null, observed_at: null,
  }
  const running: Schema<'JobDetail'> = {
    job: {
      id: 10, project_id: 123, resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 68 },
      trigger: { origin: 'webhook', kind: 'pipeline', pipeline_id: 90, pipeline_status: 'failed',
        pipeline_sha: '4444444444444444444444444444444444444444', branch: 'fix/timeout',
        receipt_id: 'c6d7f6de-e857-4a87-a96b-b108c80b726c', action_id: null },
      lifecycle: 'running', outcome: null, execution_mode: 'live', created_at: at(90), started_at: at(75), finished_at: null,
      context: { observed_at: at(70), project_path: 'demo/project', title: 'Repair request timeout regression',
        web_url: 'https://gitlab.example.test/demo/project/-/merge_requests/68' },
      progress: { phase: 'agent', phase_observed_at: at(60), process_started_at: at(60), last_output_at: at(5) },
      attention: { requires_human_review: null, acknowledged: false, acknowledged_at: null },
      cancel_requested: false, can_cancel: true,
      model_selection: { model: 'litellm/tencent-kimi-k3.1-pro', name: 'Kimi K3.1 Pro', source: 'explicit', source_job_id: null, selected_at: at(90) },
    },
    execution_target: { project_id: 123, merge_request_iid: 68, source_branch: 'fix/timeout', target_branch: 'main',
      source_revision: '4444444444444444444444444444444444444444', work_kind: 'coding', observed_at: at(70) },
    report: structuredClone(emptyReport), verification: structuredClone(emptyVerification),
    publication: structuredClone(emptyPublication), related_job_ids: [], related_jobs_truncated: false, observed_at: at(0),
  }
  const queued = structuredClone(running)
  queued.job = {
    ...queued.job, id: 11, resource: { project_id: 123, resource_type: 'issue', resource_iid: 91 },
    trigger: { origin: 'manual', kind: 'issue', pipeline_id: null, pipeline_status: null, pipeline_sha: null,
      branch: null, receipt_id: null, action_id: null },
    lifecycle: 'queued', created_at: at(15), started_at: null,
    context: { observed_at: at(15), project_path: 'demo/project', title: 'Add pagination to project search',
      web_url: 'https://gitlab.example.test/demo/project/-/issues/91' },
    progress: { phase: null, phase_observed_at: null, process_started_at: null, last_output_at: null },
    model_selection: { model: 'litellm/tencent-kimi-k3.1-pro', name: 'Kimi K3.1 Pro', source: 'default', source_job_id: null, selected_at: at(15) },
  }
  queued.execution_target = null

  const blocked = structuredClone(running)
  blocked.job = {
    ...blocked.job, id: 9, resource: { project_id: 123, resource_type: 'merge_request', resource_iid: 69 },
    trigger: { ...blocked.job.trigger, pipeline_id: 89, receipt_id: null },
    lifecycle: 'finished', outcome: 'needs_human', created_at: at(600), started_at: at(590), finished_at: at(180),
    context: { observed_at: at(590), project_path: 'demo/project', title: 'Required browser check unavailable',
      web_url: 'https://gitlab.example.test/demo/project/-/merge_requests/69' },
    progress: { phase: 'worker_checks', phase_observed_at: at(185), process_started_at: at(580), last_output_at: at(185) },
    attention: { requires_human_review: true, acknowledged: false, acknowledged_at: null }, can_cancel: false,
  }
  blocked.execution_target = { ...running.execution_target!, merge_request_iid: 69 }
  blocked.report = { ...emptyReport, availability: 'available', diagnosis: 'The required browser capability is unavailable.',
    limitations: ['Human review is still required. Acknowledgment does not resolve this blocker.'] }
  blocked.verification = { ...emptyVerification, availability: 'available', status: 'incomplete', total_checks: 1,
    checks: [{ name: 'required browser check', kind: 'browser', required: true, status: 'unavailable', revision: null,
      exit_code: null, artifact_ids: [] }], limitations: ['A missing required check is an evidence gap, not a pass.'] }
  blocked.publication = { ...emptyPublication, availability: 'available' }

  const legacy = structuredClone(canceled)
  legacy.job = {
    id: 4, project_id: null, resource: null,
    trigger: { origin: 'unknown', kind: 'unknown', pipeline_id: null, pipeline_status: null, pipeline_sha: null,
      branch: null, receipt_id: null, action_id: null },
    lifecycle: 'unknown', outcome: 'unknown', execution_mode: 'unknown', created_at: null, started_at: null, finished_at: null,
    context: null, progress: { phase: null, phase_observed_at: null, process_started_at: null, last_output_at: null },
    attention: { requires_human_review: null, acknowledged: false, acknowledged_at: null }, cancel_requested: false, can_cancel: false,
  }
  legacy.execution_target = null
  legacy.report = { ...emptyReport, availability: 'not_recorded' }
  legacy.verification = { ...emptyVerification, availability: 'not_recorded', status: 'unknown' }
  legacy.publication = { ...emptyPublication, availability: 'not_recorded', status: 'unknown' }

  return new Map([queued, running, blocked, structuredClone(canceled), legacy].map((detail) => [detail.job.id, detail]))
}

export function healthFixture(jobs: Schema<'JobSummary'>[], status: Schema<'Health'>['status'], automationState: Schema<'AutomationSnapshot'>['state'] = 'enabled', runtimeId = 'abb1ac0f-3dcb-457e-a9a2-8b1a977096e8', pipelineEnabled = true, pipelineEpoch = 0): Schema<'Health'> {
  const queued = jobs.filter((job) => job.lifecycle === 'queued')
  const running = jobs.filter((job) => job.lifecycle === 'running')
  const now = new Date().toISOString()
  const pending = running.filter((job) => job.cancel_requested).length
  const enabled = pipelineEnabled && automationState === 'enabled'
  return { status, receiver_alive: true, worker_threads_alive: status === 'degraded' ? 1 : 2, worker_threads_expected: 2,
    pipeline_automation: { supported: true, runtime_id: runtimeId, epoch: pipelineEpoch,
      enabled, state: pending && !pipelineEnabled ? 'stopping' : enabled ? 'on' : 'off', pending_cancellations: pending,
      can_turn_on: automationState === 'enabled' && !enabled && pending === 0,
      can_turn_off: enabled || pending > 0, observed_at: now },
    automation: { state: automationState, runtime_id: runtimeId, release_id: null, config_digest: null, policy_digest: null,
      active_work: automationState === 'held' || automationState === 'unknown' ? 0 : running.length,
      publication_in_flight: 0, historical_backlog: automationState === 'held' ? queued.length + running.length : 0,
      reconciliation_required: automationState === 'held' && running.length > 0, reason_code: 'fixture_observation', observed_at: now },
    housekeeping_heartbeat_at: now, queued_jobs: queued.length, running_jobs: running.length,
    oldest_queued_at: queued.at(-1)?.created_at ?? null, available_slots: enabled ? Math.max(0, 2 - running.length) : 0,
    available_memory_mb: 8192, capacity_observed_at: now,
    limitations: ['Liveness is not evidence of agent progress, GitLab connectivity or repair correctness.'], observed_at: now }
}
