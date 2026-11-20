import { createContext } from 'react'
import type { Schema } from '../api/types'
import type { QuerySnapshot } from '../data/polling'

export interface AutomationObservation {
  health: QuerySnapshot<Schema<'Health'>> & { refresh: () => Promise<void> }
  snapshot: Schema<'AutomationSnapshot'> | null
  changesAllowed: boolean
  holdAllowed: boolean
  pipeline: Schema<'PipelineAutomationSnapshot'> | null
  pipelineOnAllowed: boolean
  pipelineOffAllowed: boolean
}

export const AutomationContext = createContext<AutomationObservation>({
  health: { data: null, error: null, loading: true, refreshing: false, stale: true, receivedAt: null, refresh: () => Promise.resolve() },
  snapshot: null, changesAllowed: false, holdAllowed: false,
  pipeline: null, pipelineOnAllowed: false, pipelineOffAllowed: false,
})
