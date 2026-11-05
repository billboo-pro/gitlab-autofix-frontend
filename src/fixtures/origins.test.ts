import { describe, expect, it, vi } from 'vitest'
import { createFixtureBackend } from './backend'

describe('configured-origin fixture isolation', () => {
  it('serves only its configured simulated origin without any real network fallback', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    vi.stubGlobal('fetch', fetch)
    const backend = createFixtureBackend({ browserOrigin: 'https://dashboard.example.test' })
    expect((await backend.fetch('https://dashboard.example.test/api/v1/auth/session')).status).toBe(200)
    await expect(backend.fetch('http://localhost:5173/api/v1/auth/session')).rejects.toThrow(/Fixture transport rejects/)
    expect(fetch).not.toHaveBeenCalled()
  })
})
