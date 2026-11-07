import { useCallback, useMemo, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string) {
  const media = useMemo(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query) : null, [query])
  const subscribe = useCallback((notify: () => void) => {
    media?.addEventListener('change', notify)
    return () => media?.removeEventListener('change', notify)
  }, [media])
  // Server rendering/hydration and environments without matchMedia use the wide
  // structure. React reconciles the browser snapshot when subscribing.
  return useSyncExternalStore(subscribe, () => media?.matches ?? true, () => true)
}
