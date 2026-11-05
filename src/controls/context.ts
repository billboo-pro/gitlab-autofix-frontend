import { createContext } from 'react'
import type { ControlController, ControlSnapshot } from './controller'

export const ControlsContext = createContext<{ controller: ControlController; state: ControlSnapshot } | null>(null)
