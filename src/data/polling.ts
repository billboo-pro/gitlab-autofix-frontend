import { ApiError, asApiError } from '../api/errors'

export type Loader<T> = (signal: AbortSignal) => Promise<T>
export interface QuerySnapshot<T> {
  data: T | null
  error: ApiError | null
  loading: boolean
  refreshing: boolean
  stale: boolean
  receivedAt: string | null
}

// Scheduling happens after settlement, never on an independent request interval.
// Subscribers see one retained snapshot; obsolete requests cannot publish into it.
export class PollingResource<T> {
  private snapshot: QuerySnapshot<T> = {
    data: null, error: null, loading: true, refreshing: false, stale: false, receivedAt: null,
  }
  private listeners = new Set<() => void>()
  private active = false
  private generation = 0
  private inFlight: Promise<void> | null = null
  private controller: AbortController | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private freshnessTimer: ReturnType<typeof setTimeout> | undefined
  private load: Loader<T>
  private interval: number

  constructor(load: Loader<T>, interval = 2000) {
    this.load = load
    this.interval = interval
  }

  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private publish(patch: Partial<QuerySnapshot<T>>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((listener) => listener())
  }

  start = () => {
    this.active = true
    void this.refresh()
    return this.stop
  }

  stop = () => {
    this.active = false
    this.generation++
    clearTimeout(this.timer)
    clearTimeout(this.freshnessTimer)
    this.controller?.abort()
    this.controller = null
    this.inFlight = null
    this.publish({ data: null, error: null, loading: true, refreshing: false, stale: false, receivedAt: null })
  }

  refresh = (): Promise<void> => {
    if (this.inFlight) return this.inFlight
    clearTimeout(this.timer)
    const generation = this.generation
    const controller = new AbortController()
    this.controller = controller
    this.publish({ refreshing: true })
    const promise = Promise.resolve().then(async () => {
      try {
        const data = await this.load(controller.signal)
        if (controller.signal.aborted || generation !== this.generation) return
        clearTimeout(this.freshnessTimer)
        this.publish({ data, error: null, loading: false, refreshing: false, stale: false, receivedAt: new Date().toISOString() })
        if (this.active) this.freshnessTimer = setTimeout(() => {
          this.publish({ stale: true, error: new ApiError(0, 'freshness_elapsed', 'No fresh response within five seconds. The retained snapshot is not current.') })
        }, 5000)
      } catch (error) {
        if (controller.signal.aborted || generation !== this.generation) return
        this.publish({ error: asApiError(error), loading: false, refreshing: false, stale: this.snapshot.data !== null })
      } finally {
        if (generation === this.generation) this.inFlight = null
        if (this.active && generation === this.generation) {
          this.timer = setTimeout(() => { void this.refresh() }, this.interval)
        }
      }
    })
    this.inFlight = promise
    return promise
  }
}
