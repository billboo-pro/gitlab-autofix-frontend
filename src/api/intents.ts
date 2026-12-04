import type { Schema } from './types'
import { ApiError } from './errors'
import { idPath, isOpaqueId } from './identifiers'

export type ControlSpec =
  | { readonly kind: 'start'; readonly resource: Readonly<Schema<'StartInput'>> }
  | { readonly kind: 'cancel' | 'acknowledge' | 'replay_candidate'; readonly jobId: number }
  | { readonly kind: 'reset_budget'; readonly projectId: number; readonly mrId: number }
  | { readonly kind: 'hold'; readonly runtimeId: string }
  | { readonly kind: 'pipeline_switch'; readonly runtimeId: string; readonly epoch: number; readonly enabled: boolean }

export interface ControlIntent { readonly key: string; readonly spec: ControlSpec; readonly principalId: string }

export function newControlIntent(spec: ControlSpec, principalId: string, key: string = crypto.randomUUID()): ControlIntent {
  if (!isOpaqueId(principalId)) throw new ApiError(0, 'invalid_intent', 'A control intent requires a verified opaque principal ID. No request was sent.')
  if (!/^[!-~]{1,128}$/.test(key)) throw new ApiError(0, 'invalid_intent', 'Use an opaque ASCII idempotency key of 1–128 characters.')
  let frozen: ControlSpec
  if (spec.kind === 'start') {
    idPath(spec.resource.project_id)
    idPath(spec.resource.resource_iid)
    if (!['issue', 'merge_request'].includes(spec.resource.resource_type)) throw new ApiError(0, 'invalid_intent', 'Choose an issue or merge request.')
    frozen = Object.freeze({ kind: 'start', resource: Object.freeze({
      project_id: spec.resource.project_id, resource_type: spec.resource.resource_type, resource_iid: spec.resource.resource_iid,
    }) })
  } else if (spec.kind === 'pipeline_switch') {
    if (!isOpaqueId(spec.runtimeId) || !Number.isSafeInteger(spec.epoch) || spec.epoch < 0 || typeof spec.enabled !== 'boolean') {
      throw new ApiError(0, 'invalid_intent', 'Select the observed Runtime and pipeline switch epoch.')
    }
    frozen = Object.freeze({ kind: 'pipeline_switch', runtimeId: spec.runtimeId, epoch: spec.epoch, enabled: spec.enabled })
  } else if (spec.kind === 'hold') {
    if (!isOpaqueId(spec.runtimeId)) throw new ApiError(0, 'invalid_intent', 'Select the observed Runtime identity; no request was sent.')
    frozen = Object.freeze({ kind: 'hold', runtimeId: spec.runtimeId })
  } else if (spec.kind === 'reset_budget') {
    idPath(spec.projectId); idPath(spec.mrId)
    frozen = Object.freeze({ kind: spec.kind, projectId: spec.projectId, mrId: spec.mrId })
  } else {
    idPath(spec.jobId)
    frozen = Object.freeze({ kind: spec.kind, jobId: spec.jobId })
  }
  return Object.freeze({ key, spec: frozen, principalId })
}

export function intentTarget(spec: ControlSpec): string {
  if (spec.kind === 'pipeline_switch') return `Runtime ${spec.runtimeId} · pipeline Autofix ${spec.enabled ? 'On' : 'Off'} · epoch ${spec.epoch}`
  if (spec.kind === 'hold') return `Runtime ${spec.runtimeId} · Automation Hold`
  return spec.kind === 'start' ? `Project #${spec.resource.project_id} · ${spec.resource.resource_type === 'issue' ? 'Issue #' : 'MR !'}${spec.resource.resource_iid}`
    : spec.kind === 'reset_budget' ? `Project #${spec.projectId} · MR !${spec.mrId}` : `Job #${spec.jobId}`
}
