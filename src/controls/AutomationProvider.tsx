import { useCallback } from 'react'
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
  const snapshot = health.data?.automation ?? null
  const fresh = !health.stale && !health.error && !auth.stale && !auth.pending && snapshot !== null
  const stopping = health.data?.status === 'stopping'
  // A receipt is historical, not proof that an old/in-flight health read observed
  // the new hold. Keep ordinary mutations fenced while this hold intent is tracked.
  const trackedHold = state.intent?.spec.kind === 'hold' && state.intent.principalId === auth.session?.operator?.id
    && state.phase !== 'idle' && !state.receipt?.replayed
  return <AutomationContext.Provider value={{ health, snapshot,
    changesAllowed: fresh && !stopping && snapshot?.state === 'enabled' && !trackedHold,
    holdAllowed: fresh && !stopping && snapshot?.state !== 'unknown' && isOpaqueId(snapshot?.runtime_id),
  }}>{children}</AutomationContext.Provider>
}
