import { createContext } from 'react'
import type { MonitoringClient } from '../api/client'
import type { Schema } from '../api/types'
import type { ApiError } from '../api/errors'

export interface AuthContextValue {
  client: MonitoringClient
  session: Schema<'SessionState'> | null
  revoked: boolean
  lastPrincipalId: string | null
  identityGeneration: number
  loading: boolean
  stale: boolean
  pending: boolean
  error: ApiError | null
  retryAt: number
  refresh: () => Promise<void>
  login: (input: Schema<'LoginInput'>) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
