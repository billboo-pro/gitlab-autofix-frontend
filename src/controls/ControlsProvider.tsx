import { useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/useAuth'
import { ControlController } from './controller'
import { ControlsContext } from './context'

export default function ControlsProvider({ children }: { children: ReactNode }) {
  const { client } = useAuth()
  const controller = useMemo(() => new ControlController(client), [client])
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  return <ControlsContext.Provider value={{ controller, state }}>{children}</ControlsContext.Provider>
}
