import { describe, expect, it, vi } from 'vitest'
import { PollingResource } from './polling'

describe('disposed operational polling', () => {
  it('clears retained data on disposal and cannot be repopulated by an obsolete read ignoring cancellation', async () => {
    let finish!: (value: string) => void
    let started!: () => void
    let signal: AbortSignal | undefined
    const reading = new Promise<void>((resolve) => { started = resolve })
    const load = vi.fn<(signal: AbortSignal) => Promise<string>>()
      .mockResolvedValueOnce('A retained snapshot')
      .mockImplementationOnce((current) => new Promise<string>((resolve) => { signal = current; finish = resolve; started() }))
    const resource = new PollingResource(load)
    await resource.refresh()
    expect(resource.getSnapshot().data).toBe('A retained snapshot')
    const obsolete = resource.refresh()
    await reading
    resource.stop()
    try {
      expect(resource.getSnapshot().data).toBeNull()
      expect(signal?.aborted).toBe(true)
    } finally { finish('A obsolete response'); await obsolete }
    expect(resource.getSnapshot().data).toBeNull()
  })
})
