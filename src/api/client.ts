import type { ActionFilters, ArtifactContent, HttpTransport, JobFilters, LogQuery, PageQuery, ReceiptFilters, Schema } from './types'
import { ApiError, isRecord, responseError } from './errors'
import { idPath, isModelReference, isOpaqueId, opaquePath } from './identifiers'
import { assertSafeNumbers } from './protocol'
import { newControlIntent } from './intents'
import type { ControlIntent, ControlSpec } from './intents'

export interface BrowserSessionSnapshot {
  session: Schema<'SessionState'> | null
  revoked: boolean
  lastPrincipalId: string | null
  identityGeneration: number
  stale: boolean
}

export class MonitoringClient {
  private transport: HttpTransport
  private csrf: string | undefined
  private authRevision = 0
  private authSnapshot: BrowserSessionSnapshot = { session: null, revoked: false, lastPrincipalId: null, identityGeneration: 0, stale: true }
  private sessionListeners = new Set<() => void>()
  private sessionReads = new Set<AbortController>()
  private operationalReads = new Set<AbortController>()
  private authenticationChange: Promise<void> | null = null

  constructor(transport: HttpTransport = (input, init) => globalThis.fetch(input, init)) {
    this.transport = transport
  }

  getSessionSnapshot = () => this.authSnapshot
  // A UI response fence, not backend authorization or a caller-supplied actor.
  isCurrentIdentity = (principalId: string | null, generation: number) => {
    return this.authSnapshot.session?.authenticated === true
      && this.authSnapshot.session.operator?.id === principalId
      && this.authSnapshot.identityGeneration === generation
  }
  subscribeSession = (listener: () => void) => {
    this.sessionListeners.add(listener)
    return () => { this.sessionListeners.delete(listener) }
  }

  private publishSession(patch: Partial<BrowserSessionSnapshot>) {
    this.authSnapshot = { ...this.authSnapshot, ...patch }
    this.sessionListeners.forEach((listener) => listener())
  }

  markSessionStale = () => {
    if (!this.authSnapshot.stale) this.publishSession({ stale: true })
  }

  private remember(session: Schema<'SessionState'> | null, revoked = false) {
    const principalId = session?.authenticated ? session.operator!.id : null
    if ((principalId && principalId !== this.authSnapshot.lastPrincipalId)
        || (this.authSnapshot.session?.authenticated && !session?.authenticated)) {
      this.authRevision++
      this.invalidateReads()
    }
    this.csrf = session?.csrf_token
    this.publishSession({ session, revoked, lastPrincipalId: principalId ?? this.authSnapshot.lastPrincipalId,
      identityGeneration: this.authRevision, stale: session === null })
  }

  private invalidateReads() {
    for (const read of this.sessionReads) read.abort(new ApiError(0, 'session_superseded', 'Authentication superseded this session read.'))
    for (const read of this.operationalReads) read.abort(new ApiError(0, 'request_superseded', 'Authentication superseded this operational read.'))
  }

  private validateSession(session: Schema<'SessionState'>) {
    if (!isRecord(session) || typeof session.authenticated !== 'boolean'
         || typeof session.csrf_token !== 'string' || session.csrf_token.length < 32 || session.csrf_token.length > 256
         || (!session.authenticated && session.operator !== null)
        || (session.authenticated && (!isRecord(session.operator) || !isOpaqueId(session.operator.id)
          || typeof session.operator.username !== 'string'))) {
      throw new ApiError(0, 'invalid_response', 'The backend returned an invalid session response.')
    }
  }

  async session(signal?: AbortSignal): Promise<Schema<'SessionState'>> {
    // Response-body revisions cannot undo a stale Set-Cookie header. Session reads
    // must not straddle login/logout, even when their DTO would later be ignored.
    while (this.authenticationChange) await this.authenticationChange
    signal?.throwIfAborted()
    const revision = this.authRevision
    try {
      const session = await this.request<Schema<'SessionState'>>('/auth/session', { signal })
      this.validateSession(session)
      if (revision !== this.authRevision) {
        // A concurrent revocation/logout can supersede a bootstrap in flight.
        // Never restore its old credentials; fetch current cookie-bound material now.
        return this.session(signal)
      }
      const revoked = this.authSnapshot.revoked || (this.authSnapshot.session?.authenticated === true && !session.authenticated)
      this.remember(session, revoked)
      return session
    }
    catch (error) {
      if (error instanceof ApiError && error.code === 'session_superseded' && !signal?.aborted) {
        return this.session(signal)
      }
      if (!signal?.aborted) this.markSessionStale()
      throw error
    }
  }

  async login(input: Schema<'LoginInput'>): Promise<Schema<'AuthenticatedSession'>> {
    return this.changeAuthentication(async () => {
      const session = await this.request<Schema<'AuthenticatedSession'>>('/auth/login', { method: 'POST', body: input })
      this.validateSession(session)
      if (!session.authenticated) throw new ApiError(0, 'invalid_response', 'The backend did not return an authenticated login session.')
      this.remember(session)
      return session
    })
  }

  async logout(): Promise<void> {
    return this.changeAuthentication(async () => {
      await this.request<void>('/auth/logout', { method: 'POST' })
      this.remember(null)
    })
  }

  private async changeAuthentication<T>(change: () => Promise<T>): Promise<T> {
    const previous = this.authenticationChange
    let settled!: () => void
    const current = new Promise<void>((resolve) => { settled = resolve })
    this.authenticationChange = current
    try {
      if (previous) await previous
      this.authRevision++
      this.invalidateReads()
      this.publishSession({ identityGeneration: this.authRevision })
      return await change()
    } catch (failure) {
      const error = failure instanceof ApiError ? failure : null
      if (!error || error.status === 0 || error.status >= 500 || error.status === 403) this.markSessionStale()
      throw failure
    } finally {
      settled()
      if (this.authenticationChange === current) this.authenticationChange = null
    }
  }

  overview(signal?: AbortSignal): Promise<Schema<'Overview'>> {
    return this.request('/overview', { signal })
  }

  health(signal?: AbortSignal): Promise<Schema<'Health'>> {
    return this.request('/health', { signal })
  }

  projects(signal?: AbortSignal): Promise<Schema<'ProjectList'>> {
    return this.request('/projects', { signal })
  }

  async models(signal?: AbortSignal): Promise<Schema<'ModelCatalog'>> {
    const result = await this.request<Schema<'ModelCatalog'>>('/models', { signal })
    if (!isRecord(result) || !Array.isArray(result.items) || result.items.length > 4096
        || !Number.isSafeInteger(result.revision) || result.revision < 0
        || !['available', 'cached', 'unavailable'].includes(result.availability)
        || result.items.some((item) => !isRecord(item) || !isModelReference(item.model)
          || typeof item.name !== 'string' || item.name.length > 256 || typeof item.available !== 'boolean'
          || (item.reason !== null && typeof item.reason !== 'string'))
        || new Set(result.items.map((item) => item.model)).size !== result.items.length) {
      throw new ApiError(0, 'invalid_response', 'The backend returned an invalid fixing-model inventory.')
    }
    return { items: result.items.map(({ model, name, available, reason }) => ({ model, name, available, reason })),
      revision: result.revision, availability: result.availability, observed_at: result.observed_at, refresh_error: result.refresh_error }
  }

  async modelSettings(signal?: AbortSignal): Promise<Schema<'ModelSettings'>> {
    const result = await this.request<Schema<'ModelSettings'>>('/settings', { signal })
    if (!isRecord(result) || !isModelReference(result.default_model)
        || !Number.isSafeInteger(result.revision) || result.revision < 0
        || (result.updated_by !== null && (!isRecord(result.updated_by)
          || !['dashboard_operator', 'local_cli', 'unknown'].includes(result.updated_by.kind)
          || typeof result.updated_by.label !== 'string'))) {
      throw new ApiError(0, 'invalid_response', 'The backend returned invalid shared model settings.')
    }
    return { default_model: result.default_model, revision: result.revision, updated_at: result.updated_at,
      updated_by: result.updated_by ? { kind: result.updated_by.kind, id: result.updated_by.id, label: result.updated_by.label } : null }
  }

  async ownedMergeRequests(projectId: number, page = 1, signal?: AbortSignal): Promise<Schema<'OwnedMergeRequestPage'>> {
    if (!Number.isSafeInteger(page) || page < 1 || page > 100) throw new ApiError(0, 'invalid_filter', 'Choose an MR page from 1 to 100.')
    const result = await this.request<Schema<'OwnedMergeRequestPage'>>(`/projects/${idPath(projectId)}/merge-requests?page=${page}`, { signal })
    if (!Array.isArray(result.items) || result.items.length > 10 || result.page !== page || result.page_size !== 10
        || typeof result.stale !== 'boolean' || !['available', 'cached', 'unavailable'].includes(result.availability)
        || result.items.some((item) => item.project_id !== projectId || !Number.isSafeInteger(item.mr_iid) || item.mr_iid < 1
          || typeof item.title !== 'string' || typeof item.can_run !== 'boolean')) {
      throw new ApiError(0, 'invalid_response', 'Owned MR response does not match the requested project/page.')
    }
    return result
  }

  async readyIssues(projectId: number, page = 1, signal?: AbortSignal): Promise<Schema<'ReadyIssuePage'>> {
    if (!Number.isSafeInteger(page) || page < 1 || page > 100) throw new ApiError(0, 'invalid_filter', 'Choose an issue page from 1 to 100.')
    const result = await this.request<Schema<'ReadyIssuePage'>>(`/projects/${idPath(projectId)}/ready-issues?page=${page}`, { signal })
    if (!Array.isArray(result.items) || result.items.length > 10 || result.page !== page || result.page_size !== 10
        || typeof result.stale !== 'boolean' || !['available', 'cached', 'unavailable'].includes(result.availability)
        || result.items.some((item) => item.project_id !== projectId || !Number.isSafeInteger(item.issue_iid) || item.issue_iid < 1
          || typeof item.title !== 'string' || typeof item.can_run !== 'boolean'
          || !['none', 'unblocked', 'blocked'].includes(item.blocker_status) || !Array.isArray(item.blocked_by)
          || item.blocked_by.some((blocker) => (blocker.project_id !== null && (!Number.isSafeInteger(blocker.project_id) || blocker.project_id < 1))
            || !Number.isSafeInteger(blocker.issue_iid) || blocker.issue_iid < 1
            || !['opened', 'closed', 'unknown'].includes(blocker.state)
            || typeof blocker.reference !== 'string' || typeof blocker.title !== 'string'))) {
      throw new ApiError(0, 'invalid_response', 'Ready issue response does not match the requested project/page.')
    }
    return result
  }

  jobs(filters: JobFilters = {}, signal?: AbortSignal): Promise<Schema<'JobPage'>> {
    return this.request(this.query('/jobs', filters), { signal })
  }

  job(id: number, signal?: AbortSignal): Promise<Schema<'JobDetail'>> {
    return this.request(`/jobs/${idPath(id)}`, { signal })
  }

  async logs(id: number, query: LogQuery = {}, signal?: AbortSignal): Promise<Schema<'LogChunk'>> {
    if (query.cursor && query.position) throw new ApiError(0, 'invalid_filter', 'Log position cannot accompany a continuation cursor.')
    const chunk = await this.request<Schema<'LogChunk'>>(this.query(`/jobs/${idPath(id)}/logs`, query), { signal })
    if (typeof chunk.text !== 'string' || new TextEncoder().encode(chunk.text).byteLength > (query.limit_bytes ?? 65536)) {
      throw new ApiError(0, 'invalid_response', 'The log response exceeded its contracted UTF-8 limit or was invalid.')
    }
    return chunk
  }

  artifacts(id: number, query: PageQuery = {}, signal?: AbortSignal): Promise<Schema<'ArtifactPage'>> {
    return this.request(this.query(`/jobs/${idPath(id)}/artifacts`, query), { signal })
  }

  artifact(id: number, artifactId: string, signal?: AbortSignal): Promise<ArtifactContent> {
    return this.request(`/jobs/${idPath(id)}/artifacts/${opaquePath(artifactId)}`, { signal, native: true })
  }

  async budget(projectId: number, mrId: number, signal?: AbortSignal): Promise<Schema<'AttemptBudget'>> {
    const budget = await this.request<Schema<'AttemptBudget'>>(`/projects/${idPath(projectId)}/merge-requests/${idPath(mrId)}/attempt-budget`, { signal })
    if (budget.project_id !== projectId || budget.mr_iid !== mrId) throw new ApiError(0, 'invalid_response', 'Budget response did not match the requested MR.')
    return budget
  }

  receipts(filters: ReceiptFilters = {}, signal?: AbortSignal): Promise<Schema<'ReceiptPage'>> {
    return this.request(this.query('/webhook-receipts', filters), { signal })
  }

  actions(filters: ActionFilters = {}, signal?: AbortSignal): Promise<Schema<'ActionPage'>> {
    return this.request(this.query('/actions', filters), { signal })
  }

  action(id: string, signal?: AbortSignal): Promise<Schema<'ActionDetail'>> {
    return this.request(`/actions/${opaquePath(id)}`, { signal })
  }

  assertControlAuthority(principalId?: string): Schema<'Operator'> {
    const session = this.authSnapshot.session
    if (session?.authenticated && principalId && session.operator!.id !== principalId) {
      throw new ApiError(0, 'intent_principal_mismatch', 'This intent belongs to another dashboard account. No request was sent; inspect Actions before creating new work.')
    }
    if (!session?.authenticated || this.authSnapshot.stale || this.authenticationChange) {
      throw new ApiError(0, 'principal_unavailable', 'A fresh authenticated session is required before submitting this intent. No request was sent.')
    }
    return session.operator!
  }

  createIntent(spec: ControlSpec, key?: string): ControlIntent {
    return newControlIntent(spec, this.assertControlAuthority().id, key)
  }

  async submit(intent: ControlIntent): Promise<Schema<'ControlReceipt'>> {
    const { spec, key } = newControlIntent(intent.spec, intent.principalId, intent.key)
    this.assertControlAuthority(intent.principalId)
    if (spec.kind === 'hold') return this.request('/automation/hold', { method: 'POST', body: { runtime_id: opaquePath(spec.runtimeId) }, key })
    if (spec.kind === 'pipeline_switch') return this.request('/automation/pipeline-switch', { method: 'POST',
      body: { runtime_id: opaquePath(spec.runtimeId), epoch: spec.epoch, enabled: spec.enabled }, key })
    if (spec.kind === 'start') return this.request('/jobs', { method: 'POST', body: spec.resource, key })
    if (spec.kind === 'set_default_model') return this.request('/settings/default-model', { method: 'PUT',
      body: { model: spec.model, revision: spec.revision }, key })
    if (spec.kind === 'reset_budget') return this.request(`/projects/${idPath(spec.projectId)}/merge-requests/${idPath(spec.mrId)}/attempt-budget/reset`, { method: 'POST', body: {}, key })
    if (spec.kind === 'replay_candidate') return this.request(`/jobs/${idPath(spec.jobId)}/replay-candidate`, { method: 'POST', body: {}, key })
    return this.request(`/jobs/${idPath(spec.jobId)}/${spec.kind === 'cancel' ? 'cancel' : 'acknowledgment'}`, {
      method: spec.kind === 'cancel' ? 'POST' : 'PUT', body: {}, key,
    })
  }

  private async nativeContent(response: Response): Promise<ArtifactContent> {
    const mediaType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
    if (mediaType !== 'text/plain' && mediaType !== 'application/json' && mediaType !== 'image/png') {
      throw new ApiError(0, 'invalid_response', 'Artifact content is not an allowed text, JSON or PNG media type.')
    }
    const blob = await response.blob()
    if (mediaType === 'image/png') {
      const prefix = new Uint8Array(await blob.slice(0, 8).arrayBuffer())
      if (![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => prefix[index] === byte)) {
        throw new ApiError(0, 'invalid_response', 'The registered PNG content was not a PNG. No preview was created.')
      }
      return { mediaType, blob }
    }
    const text = await blob.text()
    if (mediaType === 'application/json') {
      try { JSON.parse(text) }
      catch { throw new ApiError(0, 'invalid_response', 'Native JSON evidence was not valid JSON.') }
    }
    // Preserve original JSON text (including large numeric literals), not a guessed DTO.
    return { mediaType, text, blob }
  }

  private query(path: string, values: object) {
    const query = new URLSearchParams()
    Object.entries(values).forEach(([name, value]) => {
      if (typeof value === 'number' && (!Number.isSafeInteger(value) || value < 1
          || (name === 'limit' && value > 100) || (name === 'limit_bytes' && value > 65536))) {
        throw new ApiError(0, 'invalid_filter', 'Numeric filters must be positive safe integers within their contracted limits. No request was sent.')
      }
      if (value !== undefined && value !== null && value !== '') query.set(name, String(value))
    })
    return query.size ? `${path}?${query}` : path
  }

  private async request<T>(path: string, options: {
    method?: string; body?: unknown; signal?: AbortSignal; native?: boolean; key?: string
  } = {}): Promise<T> {
    const revision = this.authRevision
    const method = options.method ?? 'GET'
    const operational = !path.startsWith('/auth/')
    if (operational && this.authenticationChange) {
      throw new ApiError(0, 'request_superseded', 'Authentication is changing. No operational request was sent.')
    }
    const headers = new Headers({ Accept: options.native ? 'text/plain, application/json, image/png' : 'application/json' })
    if (method !== 'GET') {
      if (!this.csrf) throw new ApiError(0, 'missing_csrf', 'Refresh the browser session before making changes.')
      headers.set('X-CSRF-Token', this.csrf)
    }
    if (options.body !== undefined) headers.set('Content-Type', 'application/json')
    if (options.key) headers.set('Idempotency-Key', options.key)
    const body = options.body === undefined ? undefined : JSON.stringify(options.body)
    if (body && new TextEncoder().encode(body).byteLength > 16384) throw new ApiError(0, 'request_too_large', 'JSON requests are limited to 16 KiB. No request was sent.')
    const controller = new AbortController()
    if (path === '/auth/session') this.sessionReads.add(controller)
    else if (operational && method === 'GET') this.operationalReads.add(controller)
    const assertCurrent = () => {
      controller.signal.throwIfAborted()
      if (operational && revision !== this.authRevision) {
        throw new ApiError(0, 'request_superseded', 'This response belongs to an obsolete authentication generation.')
      }
    }
    let timedOut = false
    const abort = () => controller.abort()
    options.signal?.addEventListener('abort', abort, { once: true })
    if (options.signal?.aborted) controller.abort()
    const timeout = setTimeout(() => { timedOut = true; controller.abort() }, 10000)
    try {
      const response = await this.transport(`/api/v1${path}`, {
        method, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        body,
      })
      assertCurrent()
      if (!response.ok) {
        const error = await responseError(response)
        assertCurrent()
        if (response.status === 401 && path !== '/auth/login' && revision === this.authRevision) {
          this.authRevision++
          this.invalidateReads()
          this.remember(null, true)
        }
        throw error
      }
      if (response.status === 204) return undefined as T
      if (options.native) {
        const content = await this.nativeContent(response)
        assertCurrent()
        return content as T
      }
      let value: unknown
      try { value = await response.json() }
      catch {
        assertCurrent()
        throw new ApiError(0, 'invalid_response', 'The backend returned an invalid JSON response.')
      }
      assertCurrent()
      assertSafeNumbers(value)
      return value as T
    } catch (error) {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      if (error instanceof ApiError) throw error
      if (controller.signal.aborted && controller.signal.reason instanceof ApiError) throw controller.signal.reason
      throw new ApiError(0, timedOut ? 'request_timeout' : 'connection_failed', timedOut
        ? 'The monitoring request timed out. A submitted control may already have been applied.'
        : 'Cannot reach the monitoring backend. Monitoring may be disabled or disconnected.')
    } finally {
      clearTimeout(timeout)
      this.sessionReads.delete(controller)
      this.operationalReads.delete(controller)
      options.signal?.removeEventListener('abort', abort)
    }
  }
}
