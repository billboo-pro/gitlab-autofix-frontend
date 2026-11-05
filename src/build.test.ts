// @vitest-environment node
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'

describe('offline production packaging', () => {
  it.each(['production', 'private'])('identifies a %s backend build with exact public origins and verifiable assets', async (mode) => {
    const directory = await mkdtemp('/tmp/opencode/autofix-build-identity-')
    try {
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('AUTOFIX_PUBLIC_ORIGIN', 'https://dashboard.example.test')
      await build({ configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)), mode,
        logLevel: 'silent', build: { outDir: directory, emptyOutDir: true } })
      const metadata = JSON.parse(await readFile(`${directory}/build-info.json`, 'utf8'))
      expect(metadata).toMatchObject({ format_version: 1, adapter: 'backend', build_mode: mode,
        allowed_browser_origins: ['http://localhost:5173', 'http://127.0.0.1:5173', 'https://dashboard.example.test'] })
      expect(metadata.build_id).toMatch(/^sha256-[a-f0-9]{64}$/)
      expect(metadata.source_sha256).toMatch(/^[a-f0-9]{64}$/)
      expect(metadata.contract_sha256).toMatch(/^[a-f0-9]{64}$/)
      expect(metadata.files).toHaveProperty('index.html')
      for (const [file, sha256] of Object.entries(metadata.files)) {
        const content = await readFile(`${directory}/${file}`)
        expect(createHash('sha256').update(content).digest('hex')).toBe(sha256)
      }
    } finally { await rm(directory, { recursive: true, force: true }) } // only this test's owned output
  }, 30000)

  it('builds the backend adapter without shipping either simulated account password', async () => {
    const directory = await mkdtemp('/tmp/opencode/autofix-bundle-')
    try {
      vi.stubEnv('NODE_ENV', 'production')
      await build({ configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)), mode: 'production',
        logLevel: 'silent', build: { outDir: directory, emptyOutDir: true } })
      const files = await readdir(`${directory}/assets`)
      const scripts = await Promise.all(files.filter((file) => file.endsWith('.js')).map((file) => readFile(`${directory}/assets/${file}`, 'utf8')))
      expect(scripts.some((script) => script.includes('fixture-only-password'))).toBe(false)
      expect(scripts.some((script) => script.includes('fixture-invitee-password'))).toBe(false)
    } finally { await rm(directory, { recursive: true, force: true }) } // only this test's owned output
  }, 30000)
})
