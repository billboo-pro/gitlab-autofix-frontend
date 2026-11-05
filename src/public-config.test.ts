import { describe, expect, it } from 'vitest'
import { configuredBrowserOrigins } from './public-config'

describe('public build origin configuration', () => {
  it('keeps owner-local origins and adds only the explicitly configured HTTPS origin', () => {
    expect(configuredBrowserOrigins()).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173'])
    expect(configuredBrowserOrigins('https://dashboard.example.test')).toEqual([
      'http://localhost:5173', 'http://127.0.0.1:5173', 'https://dashboard.example.test',
    ])
  })

  it.each([
    'https://127.0.0.2', 'https://[2001:db8::1]', 'https://localhost',
    'https://dashboard..example.test', 'https://dashboard_example.test', 'https://dashboard.example.test.',
  ])('refuses non-DNS private origin %s before browser startup', (origin) => {
    expect(() => configuredBrowserOrigins(origin)).toThrow()
  })
})
