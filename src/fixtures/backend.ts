import type { HttpTransport, Schema } from '../api/types'
import { createJobFixtures, healthFixture } from './data'
import { artifactFixtures, artifactResponse } from './artifacts'
import { receiptFixtures } from './receipts'
import { actionFixtures } from './actions'
import { initialDefaultModel, modelCatalogFixture } from './models'
import { LOCAL_BROWSER_ORIGINS, validateBrowserOrigins } from '../public-config'

export const fixtureCredentials = { username: 'operator', password: 'fixture-only-password' }
const fixtureAccounts = [
  { ...fixtureCredentials, id: 'c19c9ac6-9a85-4424-b828-ea3fceab0e8f' },
  { username: 'invitee', password: 'fixture-invitee-password', id: '662838c9-8085-4c01-b42e-c92f28e332e5' },
]

export function fixtureError(status: number, code: string, message: string, extras: {
  actionId?: string | null; relatedJobIds?: number[]; retryAfter?: number
} = {}): Response {
  const body: Schema<'ErrorResponse'> = {
    error: { code, message, fields: [], related_job_ids: extras.relatedJobIds ?? [] },
    action_id: extras.actionId ?? null, request_id: crypto.randomUUID(),
  }
  return Response.json(body, {
    status, headers: { 'Cache-Control': 'no-store', ...(extras.retryAfter ? { 'Retry-After': String(extras.retryAfter) } : {}) },
  })
}

// Isolated HTTP-shaped fixture adapter. It has no network fallback and never reads
// document.cookie, private files, environment credentials or the neighboring backend.
export function createFixtureBackend(options: { authenticated?: boolean; pageSize?: number; browserOrigin?: string; automationState?: Schema<'AutomationSnapshot'>['state']; pipelineEnabled?: boolean } = {}) {
  const browserOrigin = options.browserOrigin ?? LOCAL_BROWSER_ORIGINS[0]
  validateBrowserOrigins([...new Set([...LOCAL_BROWSER_ORIGINS, browserOrigin])])
  let operator = { id: fixtureAccounts[0].id, username: fixtureAccounts[0].username }
  let authenticated = options.authenticated ?? false
  let csrf = crypto.randomUUID()
  let disconnected = false
  let invalidLogins = 0
  let throttledUntil = 0
  let healthStatus: Schema<'Health'>['status'] = 'healthy'
  let automationState: Schema<'AutomationSnapshot'>['state'] = options.automationState ?? 'enabled'
  let runtimeId = 'abb1ac0f-3dcb-457e-a9a2-8b1a977096e8'
  let pipelineEnabled = options.pipelineEnabled ?? true
  let pipelineEpoch = 0
  const details = createJobFixtures()
  const modelCatalog = modelCatalogFixture()
  const modelSettings: Schema<'ModelSettings'> = { default_model: initialDefaultModel, revision: 1, updated_at: new Date().toISOString(), updated_by: null }
  const artifactStore = new Map([...details.keys()].map((id) => [id, artifactFixtures(id)]))
  const cursors = new Map<string, { signature: string; after: string }>()
  const logCursors = new Map<string, { jobId: number; generation: string }>()
  const logTokens = new Map<number, string>()
  const attempts = new Map<string, number>([['123:67', 1], ['123:68', 2], ['123:69', 3]])
  const receipts = receiptFixtures()
  const actions = new Map(actionFixtures().map((action) => [action.id, action]))
  const bindings = new Map<string, { principalId: string; fingerprint: string; status: number; receipt: Schema<'ControlReceipt'>; relatedJobIds: number[] }>()
  const now = () => new Date().toISOString()
  const session = (): Schema<'SessionState'> => ({
    authenticated, operator: authenticated ? operator : null, csrf_token: csrf, observed_at: now(),
  })

  function page<T>(items: T[], url: URL, key: (item: T) => string) {
    const filters = [...url.searchParams].filter(([name]) => name !== 'cursor').sort(([a], [b]) => a.localeCompare(b))
    const signature = url.pathname + JSON.stringify(filters)
    const limit = Number(url.searchParams.get('limit') ?? 50)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return fixtureError(422, 'invalid_limit', 'Page size must be between 1 and 100.')
    const cursor = url.searchParams.get('cursor')
    const continuation = cursor ? cursors.get(cursor) : undefined
    if (cursor && (!continuation || continuation.signature !== signature)) return fixtureError(400, 'invalid_cursor', 'Return to the newest page with the current filters.')
    const remaining = [...items].sort((a, b) => key(b).localeCompare(key(a))).filter((item) => !continuation || key(item) < continuation.after)
    const selected = remaining.slice(0, Math.min(limit, options.pageSize ?? limit))
    let next_cursor: string | null = null
    if (selected.length < remaining.length && selected.length > 0) {
      next_cursor = `fixture-only+${crypto.randomUUID()}/&?=`
      cursors.set(next_cursor, { signature, after: key(selected[selected.length - 1]) })
    }
    return Response.json({ items: selected, next_cursor, observed_at: now() }, { headers: { 'Cache-Control': 'no-store' } })
  }

  function budget(projectId: number, mrId: number): Schema<'AttemptBudget'> {
    const blocking = [...details.values()].filter((detail) => {
      const job = detail.job
      return (job.lifecycle === 'queued' || job.lifecycle === 'running') && (
        (job.resource?.project_id === projectId && job.resource.resource_type === 'merge_request' && job.resource.resource_iid === mrId)
        || (detail.execution_target?.project_id === projectId && detail.execution_target.merge_request_iid === mrId))
    }).map((detail) => detail.job.id)
    const used = attempts.get(`${projectId}:${mrId}`) ?? 0
    return { project_id: projectId, mr_iid: mrId, attempts_used: used, attempt_limit: 3,
      remaining_attempts: Math.max(0, 3 - used), can_reset: blocking.length === 0,
      blocking_job_ids: blocking, blocking_jobs_truncated: false, observed_at: now() }
  }

  function control(path: string, method: string, headers: Headers, body: unknown): Response | null {
    const cancel = path.match(/^\/jobs\/(\d+)\/cancel$/)
    const replayCandidate = path.match(/^\/jobs\/(\d+)\/replay-candidate$/)
    const acknowledge = path.match(/^\/jobs\/(\d+)\/acknowledgment$/)
    const reset = path.match(/^\/projects\/(\d+)\/merge-requests\/(\d+)\/attempt-budget\/reset$/)
    const kind: Schema<'ActionKind'> | null = path === '/automation/pipeline-switch' && method === 'POST' ? 'pipeline_switch'
      : path === '/settings/default-model' && method === 'PUT' ? 'set_default_model'
      : path === '/automation/hold' && method === 'POST' ? 'hold' : path === '/jobs' && method === 'POST' ? 'start'
      : cancel && method === 'POST' ? 'cancel'
      : replayCandidate && method === 'POST' ? 'replay_candidate'
      : acknowledge && method === 'PUT' ? 'acknowledge'
      : reset && method === 'POST' ? 'reset_budget' : null
    if (!kind) return null
    const key = headers.get('Idempotency-Key')
    if (!key || !/^[!-~]{1,128}$/.test(key)) return fixtureError(422, 'idempotency_key_required', 'A valid Idempotency-Key is required.')
    const input = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null
    const fingerprint = JSON.stringify([method, path, input && Object.keys(input).sort().map((name) => [name, input[name]])])
    const original = bindings.get(key)
    if (original?.principalId === operator.id && original.fingerprint === fingerprint) {
      const action = actions.get(original.receipt.action_id)!
      action.replay_count++
      if (original.status >= 400) return fixtureError(original.status, action.result.reason_code ?? 'control_rejected', action.result.message, { actionId: action.id, relatedJobIds: original.relatedJobIds })
      return Response.json({ ...original.receipt, replayed: true, observed_at: now() }, { status: original.status, headers: { 'Cache-Control': 'no-store' } })
    }
    let resource: Schema<'Resource'> | null = null
    let jobId: number | null = cancel || replayCandidate || acknowledge ? Number((cancel ?? replayCandidate ?? acknowledge)![1]) : null
    if (kind === 'start' && input && Number.isSafeInteger(input.project_id) && Number.isSafeInteger(input.resource_iid)
        && Number(input.project_id) > 0 && Number(input.resource_iid) > 0 && ['issue', 'merge_request'].includes(String(input.resource_type))) {
      resource = { project_id: Number(input.project_id), resource_type: input.resource_type as Schema<'Resource'>['resource_type'], resource_iid: Number(input.resource_iid) }
    } else if (reset) resource = { project_id: Number(reset[1]), resource_type: 'merge_request', resource_iid: Number(reset[2]) }
    else if (jobId) resource = details.get(jobId)?.job.resource ?? null
    const id = crypto.randomUUID()
    const requestedAt = now()
    const base: Schema<'ActionResult'> = { effect: 'unknown', job_id: jobId, attempts_before: null, attempts_after: null,
      acknowledged_at: null, reason_code: null, message: '', applied_at: null }

    function finish(state: Schema<'ActionState'>, result: Schema<'ActionResult'>, status: number, replayable = true, relatedJobIds: number[] = []): Response {
      const action: Schema<'Action'> = { id, kind: kind!, state, actor: { kind: 'dashboard_operator', id: operator.id, label: operator.username },
        requested_resource: resource, job_id: result.job_id, requested_at: requestedAt, finished_at: now(), result, replay_count: 0 }
      actions.set(id, action)
      const receipt: Schema<'ControlReceipt'> = { action_id: id, state, job_id: result.job_id, replayed: false, result, observed_at: now() }
      if (replayable) bindings.set(key!, { principalId: operator.id, fingerprint, status, receipt, relatedJobIds })
      return status >= 400 ? fixtureError(status, result.reason_code ?? 'control_rejected', result.message, { actionId: id, relatedJobIds })
        : Response.json(receipt, { status, headers: { 'Cache-Control': 'no-store' } })
    }
    function refuse(status: number, code: string, message: string, related: number[] = [], replayable = true) {
      return finish('rejected', { ...base, effect: 'rejected', reason_code: code, message }, status, replayable, related)
    }
    if (original) return refuse(409, 'idempotency_conflict',
      original.principalId === operator.id ? 'This key is already bound to different operation, subject or input. No additional effect.'
        : 'This key is reserved for another principal. No additional effect was accepted.', [], false)
    if (!input || (kind === 'pipeline_switch' ? Object.keys(input).sort().join(',') !== 'enabled,epoch,runtime_id' || typeof input.enabled !== 'boolean' || !Number.isSafeInteger(input.epoch) || Number(input.epoch) < 0
      : kind === 'set_default_model' ? Object.keys(input).sort().join(',') !== 'model,revision' || typeof input.model !== 'string' || !Number.isSafeInteger(input.revision) || Number(input.revision) < 0
      : kind === 'hold' ? Object.keys(input).join(',') !== 'runtime_id' : kind === 'start' ? !resource || Object.keys(input).some((key) => !['project_id', 'resource_iid', 'resource_type', 'model', 'target_branch', 'resume_from_job_id'].includes(key)) : Object.keys(input).length > 0)) {
      return refuse(422, 'invalid_control_input', kind === 'start' ? 'Start accepts resource identifiers, an optional fixing model, and an optional issue target branch.' : 'This control requires an empty JSON object.')
    }
    if (kind === 'set_default_model') {
      if (input.revision !== modelSettings.revision) return refuse(409, 'settings_revision_conflict', 'The shared default changed; reload Settings before saving.')
      const selected = modelCatalog.items.find((item) => item.model === input.model && item.available)
      if (!selected) return refuse(422, 'model_not_available', 'Choose an available fixing model.')
      const before = modelSettings.default_model
      const changed = before !== selected.model
      if (changed) {
        modelSettings.default_model = selected.model
        modelSettings.revision++
        modelSettings.updated_at = now()
        modelSettings.updated_by = { kind: 'dashboard_operator', id: operator.id, label: operator.username }
      }
      return finish(changed ? 'applied' : 'no_op', { ...base,
        effect: changed ? 'default_model_saved' : 'default_model_unchanged',
        default_model_before: before, default_model_after: selected.model, settings_revision: modelSettings.revision,
        message: 'Shared default saved for new work only; no job was started.', applied_at: now() }, 200)
    }
    if (kind === 'pipeline_switch') {
      const selectedEnabled = input.enabled === true
      if (input.runtime_id !== runtimeId || input.epoch !== pipelineEpoch) return refuse(409, 'pipeline_state_changed', 'Refresh the Runtime and pipeline switch epoch.')
      if (input.enabled && automationState !== 'enabled') return refuse(409, 'automation_held', 'Global activation remains owner-local.')
      if (input.enabled && [...details.values()].some((detail) => detail.job.lifecycle === 'running' && detail.job.cancel_requested)) return refuse(409, 'pipeline_stopping', 'Owned MR work is still stopping.')
      const changed = pipelineEnabled !== selectedEnabled
      if (changed) { pipelineEnabled = selectedEnabled; pipelineEpoch++ }
      if (!pipelineEnabled) {
        for (const detail of details.values()) {
          if (detail.job.trigger.kind !== 'pipeline' || !['queued', 'running'].includes(detail.job.lifecycle)) continue
          detail.job.cancel_requested = true
          detail.job.can_cancel = false
          if (detail.job.lifecycle === 'queued') {
            detail.job.lifecycle = 'finished'; detail.job.outcome = 'canceled'; detail.job.finished_at = now()
          }
        }
      }
      return finish(changed ? 'applied' : 'no_op', { ...base,
        effect: pipelineEnabled ? 'pipeline_armed' : 'pipeline_disabled',
        message: pipelineEnabled ? 'Future pipeline work armed; no prior work resumed.' : 'Pipeline Off; cancellation requested and monitoring remains read-only.',
        applied_at: now() }, pipelineEnabled ? 200 : 202)
    }
    if (resource && ![123, 456].includes(resource.project_id)) return refuse(422, 'project_not_configured', 'Choose a configured project.')
    if (kind === 'hold') {
      if (input.runtime_id !== runtimeId) return refuse(409, 'runtime_changed', 'The observed Runtime changed; refresh before acting.')
      if (automationState === 'enabled') automationState = [...details.values()].some((detail) => detail.job.lifecycle === 'running') ? 'draining' : 'held'
      return finish('applied', { ...base, effect: 'hold_requested', message: 'Hold requested; admitted work may still drain. No cancellation, refund or publication undo.', applied_at: now() }, 200)
    }
    if (automationState !== 'enabled') return refuse(409, 'automation_held', 'Automation Hold refuses this control; owner-local scoped maintenance is separate.')
    if (kind === 'start' && !pipelineEnabled) return refuse(409, 'pipeline_automation_off', 'Pipeline automation is Off; no manual work was started.')
    if (kind === 'start' && resource) {
      if (input.target_branch !== undefined) {
        if (resource.resource_type !== 'issue' || !['main', 'staging'].includes(String(input.target_branch))) {
          return refuse(422, 'invalid_control_input', 'Target branch selection accepts only main or staging for issues.')
        }
        if (input.resume_from_job_id !== undefined) {
          return refuse(422, 'invalid_control_input', 'Continuations inherit their original target branch.')
        }
      }
      if (input.resume_from_job_id !== undefined && input.model !== undefined) return refuse(409, 'job_model_locked', 'Continuations inherit their original fixing model.')
      if (input.resume_from_job_id !== undefined) return refuse(409, 'resume_unavailable', 'No preserved continuation candidate is supplied by this fixture.')
      const model = input.model ?? modelSettings.default_model
      const selected = modelCatalog.items.find((item) => item.model === model && item.available)
      if (!selected) return refuse(422, 'model_not_available', 'Choose an available cataloged fixing model.')
      const busy = [...details.values()].filter((detail) => ['queued', 'running'].includes(detail.job.lifecycle)
        && ((detail.job.resource?.project_id === resource!.project_id && detail.job.resource.resource_type === resource!.resource_type && detail.job.resource.resource_iid === resource!.resource_iid)
          || (resource!.resource_type === 'merge_request' && detail.execution_target?.project_id === resource!.project_id && detail.execution_target.merge_request_iid === resource!.resource_iid))).map((detail) => detail.job.id)
      if (busy.length) return refuse(409, 'target_busy', 'Known work for this resource is already queued or running.', busy)
      const known = resource.resource_type === 'issue' ? (resource.project_id === 123 ? [45, 91] : [1]) : (resource.project_id === 123 ? [67, 68, 69, 70, 71, 72] : [1])
      if (!known.includes(resource.resource_iid)) return refuse(422, 'resource_not_eligible', 'This fixture resource is not an observed eligible resource; no force override is available.')
      if (resource.resource_type === 'merge_request' && resource.resource_iid === 70) return refuse(409, 'pipeline_not_terminal', 'The backend-selected latest fixture pipeline is not terminal.')
      if (resource.resource_type === 'merge_request' && resource.resource_iid === 71) return refuse(422, 'pipeline_not_found', 'No observed MR pipeline is available.')
      jobId = Math.max(...details.keys()) + 1
      const queued = structuredClone(details.get(11)!)
      queued.job = { ...queued.job, id: jobId, project_id: resource.project_id, resource, context: null, created_at: now(),
        model_selection: { model: selected.model, name: selected.name, source: input.model === undefined ? 'default' : 'explicit', source_job_id: null, selected_at: now() },
        started_at: null, finished_at: null, execution_mode: 'unknown', lifecycle: 'queued', outcome: null,
        attention: { requires_human_review: null, acknowledged: false, acknowledged_at: null }, cancel_requested: false, can_cancel: true,
        trigger: { origin: 'manual', kind: resource.resource_type === 'issue' ? 'issue' : 'pipeline', action_id: id, receipt_id: null,
          pipeline_id: resource.resource_type === 'merge_request' ? 88 : null, pipeline_status: resource.resource_type === 'merge_request' ? resource.resource_iid === 72 ? 'failed' : 'success' : null,
          pipeline_sha: resource.resource_type === 'merge_request' ? '1111111111111111111111111111111111111111' : null, branch: null,
          ...(resource.resource_type === 'issue' && typeof input.target_branch === 'string' ? { target_branch: input.target_branch as Schema<'TargetBranch'> } : {}) } }
      queued.execution_target = null
      details.set(jobId, queued)
      return finish('applied', { ...base, effect: 'queued', job_id: jobId, message: 'Work queued; execution admission remains pending.', applied_at: now() }, 202)
    }
    if (kind === 'reset_budget' && resource) {
      const snapshot = budget(resource.project_id, resource.resource_iid)
      if (!snapshot.can_reset) return refuse(409, 'target_busy', 'Known active MR work prevents reset. The counter is unchanged.', snapshot.blocking_job_ids)
      attempts.set(`${resource.project_id}:${resource.resource_iid}`, 0)
      return finish(snapshot.attempts_used === 0 ? 'no_op' : 'applied', { ...base, effect: snapshot.attempts_used === 0 ? 'already_zero' : 'budget_reset',
        attempts_before: snapshot.attempts_used, attempts_after: 0, message: 'Counter is zero; history and pipeline claims retained. No run was started.', applied_at: now() }, 200)
    }
    const detail = jobId ? details.get(jobId) : null
    if (!detail) return refuse(404, 'not_found', 'The requested job is unknown.')
    if (kind === 'replay_candidate') {
      if (detail.job.lifecycle !== 'finished' || !detail.job.can_replay) {
        return refuse(409, 'replay_unavailable', 'No clean preserved candidate commit is available for replay.')
      }
      const newId = Math.max(...details.keys()) + 1
      const queued = structuredClone(detail)
      queued.job = { ...queued.job, id: newId, created_at: now(), started_at: null, finished_at: null,
        lifecycle: 'queued', outcome: null, cancel_requested: false, can_cancel: true, can_replay: false,
        attention: { requires_human_review: null, acknowledged: false, acknowledged_at: null } }
      details.set(newId, queued)
      return finish('applied', { ...base, effect: 'queued', job_id: newId,
        message: `Preserved candidate replay from job #${detail.job.id} queued (worker checks & delivery only; $0 LLM cost).`,
        applied_at: now() }, 202)
    }
    if (kind === 'cancel') {
      if (!['queued', 'running'].includes(detail.job.lifecycle)) return refuse(409, 'invalid_transition', 'New cancellation requires queued or running work.', [detail.job.id])
      detail.job.cancel_requested = true
      detail.job.can_cancel = false
      // A running fixture records only the request. It never pretends an agent stopped.
      if (detail.job.lifecycle === 'queued') {
        detail.job.lifecycle = 'finished'
        detail.job.outcome = 'canceled'
        detail.job.finished_at = now()
        detail.job.attention.requires_human_review = true
      }
      return finish('applied', { ...base, effect: 'cancellation_requested', message: 'Stop request recorded; not proof that a process stopped. Existing publication is preserved.', applied_at: now() }, 202)
    }
    if (detail.job.lifecycle !== 'finished' || detail.job.attention.requires_human_review !== true) return refuse(409, 'attention_not_acknowledgeable', 'Only finished jobs requiring attention can be marked seen.')
    const seen = detail.job.attention.acknowledged
    detail.job.attention.acknowledged = true
    detail.job.attention.acknowledged_at ??= now()
    return finish(seen ? 'no_op' : 'applied', { ...base, effect: seen ? 'already_acknowledged' : 'acknowledged',
      acknowledged_at: detail.job.attention.acknowledged_at, message: 'Marked seen, not resolved. Outcome, blocker, budget and evidence are unchanged.', applied_at: now() }, 200)
  }

  const transport: HttpTransport = async (input, init) => {
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (disconnected) throw new TypeError('Fixture connection unavailable')
    const url = new URL(input instanceof Request ? input.url : String(input), browserOrigin)
    if (url.origin !== browserOrigin || !url.pathname.startsWith('/api/v1/')) {
      throw new Error('Fixture transport rejects other origins or non-contract requests.')
    }
    const method = init?.method ?? 'GET'
    const headers = new Headers(init?.headers)
    const path = url.pathname.slice('/api/v1'.length)
    if (path === '/auth/session' && method === 'GET') {
      return Response.json(session(), { headers: { 'Cache-Control': 'no-store' } })
    }
    if (method !== 'GET' && headers.get('X-CSRF-Token') !== csrf) {
      return fixtureError(403, 'csrf_invalid', 'Refresh the browser session before making changes.')
    }
    if (path === '/auth/login' && method === 'POST') {
      if (Date.now() < throttledUntil) {
        return fixtureError(429, 'login_throttled', 'Please wait before signing in again.', {
          retryAfter: Math.ceil((throttledUntil - Date.now()) / 1000),
        })
      }
      const input = JSON.parse(String(init?.body ?? '{}')) as Partial<Schema<'LoginInput'>>
      const account = fixtureAccounts.find((account) => input.username === account.username && input.password === account.password)
      if (!account) {
        invalidLogins++
        if (invalidLogins >= 3) throttledUntil = Date.now() + 30000
        return fixtureError(401, 'invalid_credentials', 'Invalid username or password.')
      }
      invalidLogins = 0
      operator = { id: account.id, username: account.username }
      authenticated = true
      csrf = crypto.randomUUID()
      return Response.json(session(), { headers: { 'Cache-Control': 'no-store' } })
    }
    if (!authenticated) return fixtureError(401, 'authentication_required', 'Sign in to view monitoring data.')
    if (path === '/auth/logout' && method === 'POST') {
      authenticated = false
      csrf = crypto.randomUUID()
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
    }
    if (method !== 'GET') {
      const text = String(init?.body ?? '')
      if (new TextEncoder().encode(text).byteLength > 16384) return fixtureError(413, 'request_too_large', 'JSON requests are limited to 16 KiB.')
      let body: unknown
      try { body = JSON.parse(text) } catch { return fixtureError(400, 'invalid_json', 'A valid JSON body is required.') }
      const response = control(path, method, headers, body)
      if (response) return response
    }
    if (path === '/overview' && method === 'GET') {
      const jobs = [...details.values()].map((detail) => detail.job)
      const active = jobs.filter((job) => job.lifecycle === 'queued' || job.lifecycle === 'running')
      const attention = jobs.filter((job) => job.attention.requires_human_review === true)
      const overview: Schema<'Overview'> = {
        health: healthFixture(jobs, healthStatus, automationState, runtimeId, pipelineEnabled, pipelineEpoch), dry_run: false,
        unacknowledged_attention_count: attention.filter((job) => !job.attention.acknowledged).length,
        total_attention_count: attention.length, active_jobs: active, active_jobs_truncated: false,
        recent_jobs: jobs.slice(0, 10), observed_at: now(),
      }
      return Response.json(overview, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (path === '/health' && method === 'GET') {
      return Response.json(healthFixture([...details.values()].map((detail) => detail.job), healthStatus, automationState, runtimeId, pipelineEnabled, pipelineEpoch), { headers: { 'Cache-Control': 'no-store' } })
    }
    if (path === '/models' && method === 'GET') return Response.json(modelCatalog, { headers: { 'Cache-Control': 'no-store' } })
    if (path === '/settings' && method === 'GET') return Response.json(modelSettings, { headers: { 'Cache-Control': 'no-store' } })
    if (path === '/projects' && method === 'GET') {
      const projects: Schema<'ProjectList'> = { items: [
        { id: 123, path: 'demo/project', web_url: 'https://gitlab.example.test/demo/project' },
        { id: 456, path: 'demo/other-project', web_url: 'https://gitlab.example.test/demo/other-project' },
      ], observed_at: now() }
      return Response.json(projects, { headers: { 'Cache-Control': 'no-store' } })
    }
    const ownedMRs = path.match(/^\/projects\/(\d+)\/merge-requests$/)
    if (ownedMRs && method === 'GET') {
      const projectId = Number(ownedMRs[1])
      const currentPage = Number(url.searchParams.get('page') ?? 1)
      if (![123, 456].includes(projectId) || !Number.isInteger(currentPage) || currentPage < 1 || currentPage > 100) {
        return fixtureError(422, 'invalid_fields', 'Choose a configured project and bounded MR page.')
      }
      const items: Schema<'OwnedMergeRequest'>[] = (currentPage === 1 ? projectId === 123 ? [67, 68, 69, 70, 71, 72] : [1] : []).map((iid) => {
        const job = [...details.values()].map((detail) => detail.job).filter((job) => job.project_id === projectId
          && (job.resource?.resource_type === 'merge_request' && job.resource.resource_iid === iid
            || details.get(job.id)?.execution_target?.merge_request_iid === iid)).sort((a, b) => b.id - a.id)[0] ?? null
        const status = iid === 67 ? 'success' : iid === 70 ? 'running' : iid === 71 ? null : 'failed'
        const currentBudget = budget(projectId, iid)
        const reason = automationState !== 'enabled' ? 'Automation is held.' : !pipelineEnabled ? 'Pipeline automation is Off.' : status !== 'failed' ? 'No current failed pipeline.'
          : currentBudget.blocking_job_ids.length ? 'Active work already exists.' : currentBudget.remaining_attempts === 0 ? 'Attempt budget exhausted.' : null
        return { project_id: projectId, mr_iid: iid, title: iid === 72 ? 'Owned parser repair' : `Owned MR ${iid}`,
          source_branch: `fix/fixture-${iid}`, target_branch: 'main', source_sha: 'c'.repeat(40),
          pipeline_id: status ? 800 + iid : null, pipeline_sha: status ? 'c'.repeat(40) : null,
          pipeline_status: status, pipeline_current: status ? true : null,
          updated_at: '2026-11-20T00:00:00Z', web_url: `https://gitlab.example.test/demo/project/-/merge_requests/${iid}`,
          job, can_run: reason === null, run_block_reason: reason }
      })
      const response: Schema<'OwnedMergeRequestPage'> = { items, page: currentPage, page_size: 10, next_page: null,
        owner_id: 7, availability: automationState === 'enabled' ? 'available' : 'cached', stale: automationState !== 'enabled',
        reason: automationState === 'enabled' ? null : 'Retained MR metadata is stale while held.',
        gitlab_observed_at: '2026-11-20T00:00:00Z', observed_at: now() }
      return Response.json(response, { headers: { 'Cache-Control': 'no-store' } })
    }
    const readyIssues = path.match(/^\/projects\/(\d+)\/ready-issues$/)
    if (readyIssues && method === 'GET') {
      const projectId = Number(readyIssues[1])
      const currentPage = Number(url.searchParams.get('page') ?? 1)
      if (![123, 456].includes(projectId) || !Number.isInteger(currentPage) || currentPage < 1 || currentPage > 100) {
        return fixtureError(422, 'invalid_fields', 'Choose a configured project and bounded issue page.')
      }
      const items: Schema<'ReadyIssue'>[] = (currentPage === 1 ? projectId === 123 ? [45, 91] : [1] : []).map((iid) => {
        const job = [...details.values()].map((detail) => detail.job).filter((candidate) => candidate.project_id === projectId
          && candidate.resource?.resource_type === 'issue' && candidate.resource.resource_iid === iid).sort((a, b) => b.id - a.id)[0] ?? null
        const blockedBy: Schema<'IssueBlocker'>[] = iid === 91 ? [{
          project_id: projectId, issue_iid: 12, reference: '#12', title: 'Finalize search index schema',
          state: 'opened', web_url: `https://gitlab.example.test/demo/project/-/issues/12`,
        }] : []
        const blockerStatus: Schema<'ReadyIssue'>['blocker_status'] = blockedBy.length === 0 ? 'none' : 'blocked'
        const reason = automationState !== 'enabled' ? 'Automation is held.' : blockerStatus === 'blocked' ? 'Issue is blocked by open prerequisites.' : null
        return { project_id: projectId, issue_iid: iid, title: iid === 45 ? 'Ready parser issue' : 'Ready build issue',
          assigned_owner_id: 7, readiness: 'ready',
          created_at: iid === 45 ? '2026-11-18T09:30:00Z' : '2026-11-19T14:15:00Z',
          updated_at: '2026-11-20T00:00:00Z',
          blocker_status: blockerStatus,
          blocked_by: blockedBy,
          web_url: `https://gitlab.example.test/demo/project/-/issues/${iid}`, job, can_run: reason === null, run_block_reason: reason }
      })
      const response: Schema<'ReadyIssuePage'> = { items, page: currentPage, page_size: 10, next_page: null,
        owner_id: 7, availability: automationState === 'enabled' ? 'available' : 'cached', stale: automationState !== 'enabled',
        reason: automationState === 'enabled' ? null : 'Retained issue metadata is stale while held.',
        gitlab_observed_at: '2026-11-20T00:00:00Z', observed_at: now() }
      return Response.json(response, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (path === '/jobs' && method === 'GET') {
      const q = url.searchParams
      if (q.has('resource_iid') && (!q.has('project_id') || !q.has('resource_type'))) {
        return fixtureError(422, 'invalid_resource_filter', 'A resource number requires project and resource type.')
      }
      const matches = [...details.values()].filter((detail) => {
        const job = detail.job
        if (q.has('project_id') && job.project_id !== Number(q.get('project_id'))) return false
        const type = q.get('resource_type')
        const iid = q.has('resource_iid') ? Number(q.get('resource_iid')) : null
        if (type) {
          const resources = [job.resource, detail.publication.merge_request,
            detail.execution_target?.merge_request_iid ? { resource_type: 'merge_request', resource_iid: detail.execution_target.merge_request_iid } : null]
          if (!resources.some((resource) => resource?.resource_type === type && (iid === null || resource.resource_iid === iid))) return false
        }
        if (q.has('lifecycle') && job.lifecycle !== q.get('lifecycle')) return false
        if (q.has('outcome') && job.outcome !== q.get('outcome')) return false
        if (q.get('attention') === 'unacknowledged' && !(job.attention.requires_human_review && !job.attention.acknowledged)) return false
        if (q.get('attention') === 'acknowledged' && !(job.attention.requires_human_review && job.attention.acknowledged)) return false
        if (q.get('attention') === 'not_required' && job.attention.requires_human_review !== false) return false
        if (q.has('created_from') && (!job.created_at || Date.parse(job.created_at) < Date.parse(q.get('created_from')!))) return false
        if (q.has('created_before') && (!job.created_at || Date.parse(job.created_at) >= Date.parse(q.get('created_before')!))) return false
        return true
      }).map((detail) => detail.job)
      return page(matches, url, (job) => `${job.created_at ? new Date(job.created_at).toISOString() : '0000'}|${String(job.id).padStart(16, '0')}`)
    }
    const jobMatch = path.match(/^\/jobs\/(\d+)$/)
    if (jobMatch && method === 'GET') {
      const detail = details.get(Number(jobMatch[1]))
      return detail ? Response.json({ ...detail, observed_at: now() }, { headers: { 'Cache-Control': 'no-store' } })
        : fixtureError(404, 'not_found', 'The requested job is unknown.')
    }
    const logMatch = path.match(/^\/jobs\/(\d+)\/logs$/)
    if (logMatch && method === 'GET') {
      const jobId = Number(logMatch[1])
      const detail = details.get(jobId)
      if (!detail) return fixtureError(404, 'not_found', 'The requested job is unknown.')
      const generation = `fixture-log-${jobId}-v1`
      const cursor = url.searchParams.get('cursor')
      const continuation = cursor ? logCursors.get(cursor) : undefined
      if (cursor && (!continuation || continuation.jobId !== jobId || continuation.generation !== generation)) {
        return fixtureError(409, 'log_generation_changed', 'Log generation changed; restart with an initial position.')
      }
      if (cursor && url.searchParams.has('position')) return fixtureError(422, 'invalid_log_position', 'Position cannot accompany a cursor.')
      const availability: Schema<'Availability'> = jobId === 4 ? 'not_recorded' : detail.job.lifecycle === 'queued' ? 'pending' : 'available'
      let next_cursor: string | null = null
      if (availability === 'available' && detail.job.lifecycle === 'running') {
        next_cursor = logTokens.get(jobId) ?? `fixture-log+${crypto.randomUUID()}/&?=`
        logTokens.set(jobId, next_cursor)
        logCursors.set(next_cursor, { jobId, generation })
      }
      const text = jobId === 7 ? 'Required check recorded as passed.\nPublication independently verified before cancellation.\nFinished with canceled outcome; publication preserved.\n'
        : jobId === 9 ? 'Required browser check unavailable.\nHuman review still required.\n'
        : 'Worker prepared execution target.\nAgent process started.\nDisplay-safe fixture output; no private reasoning stream.\n'
      const chunk: Schema<'LogChunk'> = {
        availability, capture_state: availability === 'pending' ? 'waiting' : availability !== 'available' ? 'unknown'
          : detail.job.lifecycle === 'running' ? 'capturing' : jobId === 9 ? 'capped' : 'finished',
        text: availability === 'available' && !cursor ? text : '', next_cursor,
        generation: availability === 'available' ? generation : null, truncated_before: jobId === 9,
        last_output_at: detail.job.progress.last_output_at, expires_at: detail.job.finished_at
          ? new Date(Date.parse(detail.job.finished_at) + 14 * 86400000).toISOString() : null, observed_at: now(),
      }
      return Response.json(chunk, { headers: { 'Cache-Control': 'no-store' } })
    }
    const artifactsMatch = path.match(/^\/jobs\/(\d+)\/artifacts(?:\/([^/]+))?$/)
    if (artifactsMatch && method === 'GET') {
      const jobId = Number(artifactsMatch[1])
      if (!details.has(jobId)) return fixtureError(404, 'not_found', 'The requested job is unknown.')
      const artifacts = artifactStore.get(jobId) ?? []
      if (!artifactsMatch[2]) return page(artifacts, url, (artifact) => artifact.id)
      const artifact = artifacts.find((artifact) => artifact.id === artifactsMatch[2])
      if (!artifact) return fixtureError(404, 'not_found', 'No registered job-owned artifact exists with this ID.')
      if (artifact.availability === 'expired') return fixtureError(410, 'artifact_expired', 'This artifact content has expired; metadata is retained.')
      if (artifact.availability !== 'available') return fixtureError(409, 'artifact_unavailable', 'This artifact content is withheld or not yet available.')
      return artifactResponse(artifact)
    }
    const budgetMatch = path.match(/^\/projects\/(\d+)\/merge-requests\/(\d+)\/attempt-budget$/)
    if (budgetMatch && method === 'GET') {
      const projectId = Number(budgetMatch[1])
      if (![123, 456].includes(projectId)) return fixtureError(422, 'project_not_configured', 'Choose a configured project.')
      return Response.json(budget(projectId, Number(budgetMatch[2])), { headers: { 'Cache-Control': 'no-store' } })
    }
    if (path === '/webhook-receipts' && method === 'GET') {
      const q = url.searchParams
      const items = receipts.filter((receipt) => (!q.has('project_id') || receipt.project_id === Number(q.get('project_id')))
        && (!q.has('decision') || receipt.decision === q.get('decision'))
        && (!q.has('received_from') || Date.parse(receipt.received_at) >= Date.parse(q.get('received_from')!))
        && (!q.has('received_before') || Date.parse(receipt.received_at) < Date.parse(q.get('received_before')!)))
      return page(items, url, (receipt) => `${receipt.received_at}|${receipt.id}`)
    }
    if (path === '/actions' && method === 'GET') {
      const q = url.searchParams
      const items = [...actions.values()].filter((action) => (!q.has('project_id') || action.requested_resource?.project_id === Number(q.get('project_id')))
        && (!q.has('kind') || action.kind === q.get('kind')) && (!q.has('state') || action.state === q.get('state'))
        && (!q.has('requested_from') || Date.parse(action.requested_at) >= Date.parse(q.get('requested_from')!))
        && (!q.has('requested_before') || Date.parse(action.requested_at) < Date.parse(q.get('requested_before')!)))
      return page(items, url, (action) => `${new Date(action.requested_at).toISOString()}|${action.id}`)
    }
    const actionMatch = path.match(/^\/actions\/([^/]+)$/)
    if (actionMatch && method === 'GET') {
      const action = actions.get(decodeURIComponent(actionMatch[1]))
      return action ? Response.json({ action, observed_at: now() }, { headers: { 'Cache-Control': 'no-store' } })
        : fixtureError(404, 'not_found', 'The action is unknown or its retained view is no longer available.')
    }
    return fixtureError(404, 'not_found', 'This fixture resource is not available.')
  }

  return {
    fetch: transport,
    credentials: fixtureCredentials,
    setDisconnected(value: boolean) { disconnected = value },
    setHealthStatus(value: Schema<'Health'>['status']) { healthStatus = value },
    setAutomationState(value: Schema<'AutomationSnapshot'>['state']) { automationState = value },
    setAttempts(projectId: number, mrId: number, count: number) { attempts.set(`${projectId}:${mrId}`, count) },
    finishPipelineCancellation() {
      for (const detail of details.values()) if (detail.job.lifecycle === 'running' && detail.job.cancel_requested) {
        detail.job.lifecycle = 'finished'; detail.job.outcome = 'canceled'; detail.job.finished_at = now()
      }
    },
    revoke() { authenticated = false; csrf = crypto.randomUUID() },
    restart() { automationState = 'held'; pipelineEnabled = false; pipelineEpoch = 0; runtimeId = crypto.randomUUID() /* Sessions survive; execution permission does not. */ },
  }
}

export type FixtureBackend = ReturnType<typeof createFixtureBackend>
