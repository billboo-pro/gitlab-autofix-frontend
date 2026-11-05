import { useCallback } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/useAuth'
import { usePolling } from './usePolling'
import { ProjectsContext } from './projects-context'

export default function ProjectsProvider({ children }: { children: ReactNode }) {
  const { client } = useAuth()
  const load = useCallback((signal: AbortSignal) => client.projects(signal), [client])
  const query = usePolling(load)
  return <ProjectsContext.Provider value={query}>{children}</ProjectsContext.Provider>
}
