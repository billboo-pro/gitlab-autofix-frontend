import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { PollingResource } from './polling'
import type { Loader } from './polling'

export function usePolling<T>(load: Loader<T>, interval = 2000) {
  const resource = useMemo(() => new PollingResource(load, interval), [load, interval])
  const snapshot = useSyncExternalStore(resource.subscribe, resource.getSnapshot)
  useEffect(() => {
    const stop = resource.start()
    const refresh = () => { void resource.refresh() }
    window.addEventListener('online', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      stop()
    }
  }, [resource])
  return { ...snapshot, refresh: resource.refresh }
}
