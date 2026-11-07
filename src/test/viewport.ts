import { vi } from 'vitest'

// Browser boundary only: components and their authentication/control providers
// remain real. Every subscriber observes the same viewport changes.
export function stubViewport(initialWide: boolean) {
  let wide = initialWide
  const queries = new Map<string, MediaQueryList>()
  const subscriptions = new Set<EventListenerOrEventListenerObject>()
  vi.stubGlobal('matchMedia', (query: string) => {
    if (!queries.has(query)) {
      const target = new EventTarget()
      const media = target as MediaQueryList
      Object.defineProperties(media, {
        matches: { get: () => wide },
        media: { value: query },
      })
      const add = target.addEventListener.bind(target)
      const remove = target.removeEventListener.bind(target)
      target.addEventListener = (type, listener, options) => {
        if (type === 'change' && listener) subscriptions.add(listener)
        add(type, listener, options)
      }
      target.removeEventListener = (type, listener, options) => {
        if (type === 'change' && listener) subscriptions.delete(listener)
        remove(type, listener, options)
      }
      queries.set(query, media)
    }
    return queries.get(query)!
  })
  return {
    setWide(next: boolean) {
      wide = next
      for (const [query, media] of queries) {
        media.dispatchEvent(Object.assign(new Event('change'), { matches: wide, media: query }))
      }
    },
    subscriptionCount: () => subscriptions.size,
  }
}
