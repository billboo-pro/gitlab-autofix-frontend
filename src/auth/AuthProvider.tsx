import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { MonitoringClient } from '../api/client'
import { asApiError } from '../api/errors'
import type { ApiError } from '../api/errors'
import type { Schema } from '../api/types'
import { usePolling } from '../data/usePolling'
import { AuthContext } from './context'

export default function AuthProvider({ client, children }: { client: MonitoringClient; children: ReactNode }) {
  const load = useCallback((signal: AbortSignal) => client.session(signal), [client])
  const poll = usePolling(load)
  const browser = useSyncExternalStore(client.subscribeSession, client.getSessionSnapshot)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [retryAt, setRetryAt] = useState(0)
  const refresh = poll.refresh

  useEffect(() => {
    if (poll.stale || poll.error) client.markSessionStale()
  }, [client, poll.stale, poll.error])

  useEffect(() => client.subscribeSession(() => {
    if (client.getSessionSnapshot().revoked && !client.getSessionSnapshot().session) void refresh()
  }), [client, refresh])

  async function login(input: Schema<'LoginInput'>) {
    setPending(true)
    setError(null)
    try { await client.login(input); setRetryAt(0); void refresh() }
    catch (failure) {
      const error = asApiError(failure)
      setError(error)
      if (error.retryAfter) setRetryAt(Date.now() + error.retryAfter * 1000)
      if (error.status === 403) void refresh()
    } finally { setPending(false) }
  }

  async function logout() {
    setPending(true)
    setError(null)
    try { await client.logout(); await refresh() }
    catch (failure) { setError(asApiError(failure)) }
    finally { setPending(false) }
  }

  return <AuthContext.Provider value={{
    client, session: browser.session, revoked: browser.revoked,
    lastPrincipalId: browser.lastPrincipalId, identityGeneration: browser.identityGeneration,
    loading: !browser.session && !poll.error, stale: browser.stale || poll.stale || !!poll.error,
    pending, error: error ?? poll.error, retryAt, refresh, login, logout,
  }}>{children}</AuthContext.Provider>
}
