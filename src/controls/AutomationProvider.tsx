import { useCallback, useEffect } from 'react'
import type { ReactNode } from 'react'
import { isOpaqueId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { AutomationContext } from './automation-context'
import { useControls } from './useControls'

export default function AutomationProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const { state } = useControls()
  const load = useCallback((signal: AbortSignal) => auth.client.health(signal), [auth.client])
  const health = usePolling(load)
  const toggleAction = state.receipt && ['pipeline_armed', 'pipeline_disabled'].includes(state.receipt.result.effect)
    ? state.receipt.action_id : null
  const refreshHealth = health.refresh
  useEffect(() => {
    if (toggleAction) void refreshHealth()
  }, [toggleAction, refreshHealth])
  const snapshot = health.data?.automation ?? null
  const pipeline = health.data?.pipeline_automation ?? null
  const fresh = !health.stale && !health.error && !auth.stale && !auth.pending && snapshot !== null
  const stopping = health.data?.status === 'stopping'
  // A receipt is historical, not proof that an old/in-flight health read observed
  // the new hold. Keep ordinary mutations fenced while this hold intent is tracked.
  const trackedHold = state.intent?.spec.kind === 'hold' && state.intent.principalId === auth.session?.operator?.id
    && state.phase !== 'idle' && !state.receipt?.replayed
  const trackedPipelineOff = state.intent?.spec.kind === 'pipeline_switch' && !state.intent.spec.enabled
    && state.intent.principalId === auth.session?.operator?.id && state.phase !== 'idle' && !state.receipt?.replayed
    && (!pipeline || pipeline.epoch <= state.intent.spec.epoch)
  return <AutomationContext.Provider value={{ health, snapshot, pipeline,
    changesAllowed: fresh && !stopping && snapshot?.state === 'enabled' && !trackedHold && !trackedPipelineOff
      && pipeline !== null && (!pipeline.supported || pipeline.enabled),
    holdAllowed: fresh && !stopping && snapshot?.state !== 'unknown' && isOpaqueId(snapshot?.runtime_id),
    pipelineOnAllowed: fresh && !stopping && !trackedHold && !trackedPipelineOff && pipeline?.can_turn_on === true,
    pipelineOffAllowed: fresh && !stopping && pipeline?.can_turn_off === true,
  }}>{children}</AutomationContext.Provider>
}
