import type { MonitoringClient } from '../api/client'
import { ApiError, asApiError } from '../api/errors'
import type { ControlIntent, ControlSpec } from '../api/intents'
import type { Schema } from '../api/types'

export interface ControlSnapshot {
  phase: 'idle' | 'review' | 'sending' | 'accepted' | 'uncertain' | 'refused'
  intent: ControlIntent | null
  title: string
  description: string
  confirmLabel: string
  receipt: Schema<'ControlReceipt'> | null
  error: ApiError | null
  retryAt: number
  observedState: Schema<'ActionState'> | null
  notice: string | null
}

function emptySnapshot(): ControlSnapshot {
  return { phase: 'idle', intent: null, title: '', description: '', confirmLabel: '',
    receipt: null, error: null, retryAt: 0, observedState: null, notice: null }
}

// One active intent survives navigation and same-person reauthentication, not an
// account switch or a page reload.
// It contains no cookie/password/CSRF material. Only explicit human events send controls.
export class ControlController {
  private client: MonitoringClient
  private listeners = new Set<() => void>()
  private state: ControlSnapshot = emptySnapshot()
  private disconnectSession: (() => void) | null = null
  private submissionRevision = 0
  private submissionGeneration: number | null = null

  constructor(client: MonitoringClient) { this.client = client }
  getSnapshot = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    if (!this.disconnectSession) {
      this.disconnectSession = this.client.subscribeSession(this.handlePrincipal)
      this.handlePrincipal()
    }
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) { this.disconnectSession?.(); this.disconnectSession = null }
    }
  }
  private publish(patch: Partial<ControlSnapshot>) { this.state = { ...this.state, ...patch }; this.listeners.forEach((listener) => listener()) }
  private handlePrincipal = () => {
    const session = this.client.getSessionSnapshot()
    const principal = session.lastPrincipalId
    if (this.state.intent && principal && this.state.intent.principalId !== principal) {
      this.submissionRevision++
      this.submissionGeneration = null
      this.publish({ ...emptySnapshot(), notice: 'Dashboard account changed. The previous account\'s local intent and tracking were cleared. This does not cancel or undo backend work. Inspect Actions before creating a new intent.' })
    } else if (this.state.phase === 'sending' && this.submissionGeneration !== session.identityGeneration) {
      this.submissionRevision++
      this.submissionGeneration = null
      this.publish({ phase: 'uncertain', error: new ApiError(0, 'request_superseded',
        'Authentication changed while waiting for this control. It may already have been applied; inspect Actions or deliberately retry as the same account.'), retryAt: 0 })
    }
  }
  get blocked() {
    return ['review', 'sending', 'uncertain', 'refused'].includes(this.state.phase)
      || (this.state.phase === 'accepted' && (this.state.observedState ?? this.state.receipt?.state) === 'pending')
  }

  begin(spec: ControlSpec, title: string, description: string, confirmLabel: string, immediate = false) {
    this.handlePrincipal()
    if (this.blocked) return
    try {
      this.publish({ intent: this.client.createIntent(spec), title, description, confirmLabel, phase: 'review', receipt: null,
        error: null, retryAt: 0, observedState: null, notice: null })
      if (immediate) void this.send()
    } catch (failure) { this.publish({ phase: 'refused', error: asApiError(failure) }) }
  }

  confirm = () => { this.handlePrincipal(); if (this.state.phase === 'review') void this.send() }
  retry = () => {
    this.handlePrincipal()
    if (this.state.intent && ['uncertain', 'refused'].includes(this.state.phase) && Date.now() >= this.state.retryAt) void this.send()
  }
  dismissReview = () => { if (this.state.phase === 'review') this.clear() }
  clear = () => {
    if (this.state.phase !== 'sending') {
      this.submissionRevision++
      this.publish(emptySnapshot())
    }
  }
  dismissNotice = () => { this.publish({ notice: null }) }
  observe = (id: string, state: Schema<'ActionState'>) => {
    if (this.state.receipt?.action_id === id && this.state.observedState !== state) this.publish({ observedState: state })
  }

  private async send() {
    this.handlePrincipal()
    const intent = this.state.intent
    if (!intent || this.state.phase === 'sending') return
    try { this.client.assertControlAuthority(intent.principalId) }
    catch (failure) { this.publish({ phase: 'refused', error: asApiError(failure) }); return }
    const revision = ++this.submissionRevision
    const generation = this.client.getSessionSnapshot().identityGeneration
    this.submissionGeneration = generation
    const ownsResponse = () => {
      return revision === this.submissionRevision && this.state.intent === intent
        && this.client.isCurrentIdentity(intent.principalId, generation)
    }
    this.publish({ phase: 'sending', error: null })
    try {
      const receipt = await this.client.submit(intent)
      if (!ownsResponse()) return
      this.publish({ phase: 'accepted', receipt, error: null, observedState: receipt.state })
    } catch (failure) {
      if (!ownsResponse()) return
      const error = asApiError(failure)
      const localRefusal = ['missing_csrf', 'invalid_intent', 'invalid_identifier', 'invalid_filter', 'request_too_large',
        'principal_unavailable', 'intent_principal_mismatch'].includes(error.code)
      this.publish({ phase: (error.status === 0 && !localRefusal) || error.status >= 500 ? 'uncertain' : 'refused',
        error, retryAt: error.retryAfter ? Date.now() + error.retryAfter * 1000 : 0 })
    }
  }
}
