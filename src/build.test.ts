// @vitest-environment node
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'

describe('offline production packaging', () => {
  it('ships the mobile viewport, form sizing, safe areas and touch-target safeguards', async () => {
    const directory = await mkdtemp('/tmp/opencode/autofix-mobile-bundle-')
    try {
      vi.stubEnv('NODE_ENV', 'production')
      await build({ configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)), mode: 'production',
        logLevel: 'silent', build: { outDir: directory, emptyOutDir: true } })
      const html = await readFile(`${directory}/index.html`, 'utf8')
      expect(html).toContain('width=device-width, initial-scale=1.0, viewport-fit=cover')
      expect(html).not.toMatch(/user-scalable\s*=\s*no|maximum-scale/)
      const files = await readdir(`${directory}/assets`)
      const styles = (await Promise.all(files.filter((file) => file.endsWith('.css')).map((file) => readFile(`${directory}/assets/${file}`, 'utf8')))).join('').replace(/\s+/g, '')
      for (const selector of ['app-shell', 'login-page']) {
        // @apply can split a selector around its responsive utility rules.
        const rule = [...styles.matchAll(new RegExp(`\\.${selector}\\{([^}]*)\\}`, 'g'))].map((match) => match[1]).join(';')
        expect(rule).toContain('min-height:100vh')
        for (const edge of ['top', 'right', 'bottom', 'left']) expect(rule).toContain(`env(safe-area-inset-${edge}`)
      }
      const dynamicViewport = styles.match(/@supports\(min-height:100dvh\)\{([^}]*)\}/)?.[1] ?? ''
      for (const selector of ['.app-shell', '.login-page']) expect(dynamicViewport).toContain(selector)
      expect(dynamicViewport).toContain('min-height:100dvh')
      expect(styles).toMatch(/@media\((?:max-width:640px|width<=640px)\)\{input,select,textarea\{font-size:16px/)
      const tabs = styles.match(/\.mobile-tabs\{([^}]*)\}/)?.[1] ?? ''
      expect(tabs).toContain('position:fixed')
      expect(tabs).toContain('bottom:0')
      expect(tabs).toContain('grid-template-columns:repeat(5,minmax(0,1fr))')
      for (const edge of ['right', 'bottom', 'left']) expect(tabs).toContain(`env(safe-area-inset-${edge}`)
      const coarse = styles.match(/@media\(pointer:coarse\)\{(.*?)\}\}/)?.[1] ?? ''
      for (const selector of ['button', 'input', 'select', 'textarea', 'summary', 'a[href]', '[role=button]']) expect(coarse).toContain(selector)
      expect(coarse).toContain('min-height:44px')
      expect(coarse).toContain('min-width:44px')
    } finally { await rm(directory, { recursive: true, force: true }) } // only this test's owned output
  }, 30000)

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
