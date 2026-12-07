import { useCallback } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/useAuth'
import { usePolling } from './usePolling'
import { ModelsContext } from './models-context'

export default function ModelsProvider({ children }: { children: ReactNode }) {
  const { client } = useAuth()
  const loadCatalog = useCallback((signal: AbortSignal) => client.models(signal), [client])
  const loadSettings = useCallback((signal: AbortSignal) => client.modelSettings(signal), [client])
  const catalog = usePolling(loadCatalog)
  const settings = usePolling(loadSettings)
  return <ModelsContext.Provider value={{ catalog, settings }}>{children}</ModelsContext.Provider>
}
