import type { Schema } from './types'
import { ApiError } from './errors'
import { idPath, isModelReference, isOpaqueId } from './identifiers'

export type ControlSpec =
  | { readonly kind: 'start'; readonly resource: Readonly<Schema<'StartInput'>> }
  | { readonly kind: 'cancel' | 'acknowledge' | 'replay_candidate'; readonly jobId: number }
  | { readonly kind: 'reset_budget'; readonly projectId: number; readonly mrId: number }
  | { readonly kind: 'hold'; readonly runtimeId: string }
  | { readonly kind: 'pipeline_switch'; readonly runtimeId: string; readonly epoch: number; readonly enabled: boolean }
  | { readonly kind: 'set_default_model'; readonly model: string; readonly revision: number }

export interface ControlIntent { readonly key: string; readonly spec: ControlSpec; readonly principalId: string }

export function newControlIntent(spec: ControlSpec, principalId: string, key: string = crypto.randomUUID()): ControlIntent {
  if (!isOpaqueId(principalId)) throw new ApiError(0, 'invalid_intent', 'A control intent requires a verified opaque principal ID. No request was sent.')
  if (!/^[!-~]{1,128}$/.test(key)) throw new ApiError(0, 'invalid_intent', 'Use an opaque ASCII idempotency key of 1–128 characters.')
  let frozen: ControlSpec
  if (spec.kind === 'start') {
    idPath(spec.resource.project_id)
    idPath(spec.resource.resource_iid)
    if (!['issue', 'merge_request'].includes(spec.resource.resource_type)) throw new ApiError(0, 'invalid_intent', 'Choose an issue or merge request.')
    if (spec.resource.model !== undefined && !isModelReference(spec.resource.model)) throw new ApiError(0, 'invalid_intent', 'Choose a cataloged LiteLLM fixing model.')
    if (spec.resource.target_branch !== undefined) {
      if (spec.resource.resource_type !== 'issue') throw new ApiError(0, 'invalid_intent', 'Target branch selection is only supported for issues.')
      if (!['main', 'staging'].includes(spec.resource.target_branch)) throw new ApiError(0, 'invalid_intent', 'Choose a supported target branch: main or staging.')
    }
    if (spec.resource.resume_from_job_id !== undefined) {
      idPath(spec.resource.resume_from_job_id)
      if (spec.resource.model !== undefined) throw new ApiError(0, 'invalid_intent', 'Continuations inherit their original model; no override is allowed.')
      if (spec.resource.target_branch !== undefined) throw new ApiError(0, 'invalid_intent', 'Continuations inherit their original target branch; no override is allowed.')
    }
    frozen = Object.freeze({ kind: 'start', resource: Object.freeze({
      project_id: spec.resource.project_id, resource_type: spec.resource.resource_type, resource_iid: spec.resource.resource_iid,
      ...(spec.resource.model === undefined ? {} : { model: spec.resource.model }),
      ...(spec.resource.target_branch === undefined ? {} : { target_branch: spec.resource.target_branch }),
      ...(spec.resource.resume_from_job_id === undefined ? {} : { resume_from_job_id: spec.resource.resume_from_job_id }),
    }) })
  } else if (spec.kind === 'set_default_model') {
    if (!isModelReference(spec.model) || !Number.isSafeInteger(spec.revision) || spec.revision < 0) {
      throw new ApiError(0, 'invalid_intent', 'Choose a cataloged fixing model and the observed settings revision.')
    }
    frozen = Object.freeze({ kind: 'set_default_model', model: spec.model, revision: spec.revision })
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
  if (spec.kind === 'set_default_model') return `Default fixing model → ${spec.model} · revision ${spec.revision}`
  if (spec.kind === 'pipeline_switch') return `Runtime ${spec.runtimeId} · pipeline Autofix ${spec.enabled ? 'On' : 'Off'} · epoch ${spec.epoch}`
  if (spec.kind === 'hold') return `Runtime ${spec.runtimeId} · Automation Hold`
  return spec.kind === 'start' ? `Project #${spec.resource.project_id} · ${spec.resource.resource_type === 'issue' ? 'Issue #' : 'MR !'}${spec.resource.resource_iid}${spec.resource.target_branch ? ` → ${spec.resource.target_branch}` : ''}`
    : spec.kind === 'reset_budget' ? `Project #${spec.projectId} · MR !${spec.mrId}` : `Job #${spec.jobId}`
}
