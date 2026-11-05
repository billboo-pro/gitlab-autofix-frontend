// @vitest-environment node
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer, loadConfigFromFile, preview } from 'vite'
import { describe, expect, it } from 'vitest'
import { localServer } from '../config/local-server.ts'

function listen(server: http.Server, host: string, port = 0) {
  return new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => { server.removeListener('error', reject); resolve() })
  })
}
function close(server: http.Server) {
  return new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
}
function request(url: string, options: http.RequestOptions, body: string) {
  return new Promise<{ body: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
    const req = http.request(url, { ...options, agent: false }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('end', () => resolve({ body: Buffer.concat(chunks).toString(), headers: response.headers }))
    })
    req.on('error', reject)
    req.end(body)
  })
}

describe('local development and preview integration configuration', () => {
  it('pins the real dev/preview origin, upstream, strict port and non-rewriting object proxy', async () => {
    const configFile = fileURLToPath(new URL('../vite.config.ts', import.meta.url))
    const result = await loadConfigFromFile({ command: 'serve', mode: 'integration' }, configFile)
    for (const config of [result!.config.server, result!.config.preview]) {
      expect(config).toMatchObject({ host: 'localhost', port: 5173, strictPort: true,
        proxy: { '/api': { target: 'http://127.0.0.1:5001', changeOrigin: false } } })
      expect(config!.proxy!['/api']).not.toHaveProperty('rewrite')
      expect(config!.proxy!['/api']).not.toHaveProperty('cookieDomainRewrite')
    }
    expect(result!.config.define?.__AUTOFIX_MODE__).toBe('"backend"')
  })

  it.each(['dev', 'preview'] as const)('%s forwards paths/queries, Host/Origin, cookies, CSRF and idempotency headers unchanged', async (mode) => {
    // Ephemeral, owned loopback listeners: never contact the real backend on 5001.
    const upstream = http.createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
        'Set-Cookie': 'autofix_session=fixture-only; HttpOnly; SameSite=Strict; Path=/api/v1' })
      res.end(JSON.stringify({ path: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() }))
    })
    await listen(upstream, '127.0.0.1')
    const upstreamPort = (upstream.address() as AddressInfo).port
    const root = await mkdtemp('/tmp/opencode/autofix-proxy-')
    await writeFile(`${root}/index.html`, '<!doctype html><html lang="en"><title>Isolated fixture</title><body>Fixture</body></html>')
    const testServer = { ...localServer, port: 0,
      proxy: { '/api': { ...localServer.proxy['/api'], target: `http://127.0.0.1:${upstreamPort}` } } }
    const config = { configFile: false as const, root, server: testServer, preview: testServer,
      build: { outDir: root }, logLevel: 'silent' as const, optimizeDeps: { noDiscovery: true } }
    let frontend: Awaited<ReturnType<typeof createServer>> | Awaited<ReturnType<typeof preview>> | undefined
    try {
      frontend = mode === 'dev' ? await createServer(config) : await preview(config)
      if (mode === 'dev') await (frontend as Awaited<ReturnType<typeof createServer>>).listen()
      const address = frontend.httpServer!.address() as AddressInfo
      expect(['127.0.0.1', '::1']).toContain(address.address)
      const origin = `http://localhost:${address.port}`
      const path = '/api/v1/jobs?cursor=opaque%2F%26%3F%3D&limit=1'
      const body = '{"project_id":1,"resource_type":"issue","resource_iid":2}'
      const response = await request(`${origin}${path}`, { method: 'POST', headers: {
        Origin: origin, Cookie: 'autofix_session=fixture-browser-cookie', 'X-CSRF-Token': 'fixture-csrf-only',
        'Idempotency-Key': 'fixture-intent-only', 'Content-Type': 'application/json',
      } }, body)
      expect(JSON.parse(response.body)).toMatchObject({ path, body, headers: {
        host: `localhost:${address.port}`, origin, cookie: 'autofix_session=fixture-browser-cookie',
        'x-csrf-token': 'fixture-csrf-only', 'idempotency-key': 'fixture-intent-only',
      } })
      expect(response.headers['set-cookie']).toEqual(['autofix_session=fixture-only; HttpOnly; SameSite=Strict; Path=/api/v1'])
      expect(response.headers['cache-control']).toBe('no-store')
    } finally {
      await frontend?.close()
      await close(upstream)
      await rm(root, { recursive: true, force: true }) // only this test's owned directory
    }
  })

  it('refuses an occupied loopback port instead of choosing another origin', async () => {
    const occupied = http.createServer()
    await listen(occupied, 'localhost')
    const port = (occupied.address() as AddressInfo).port
    const frontend = await createServer({ configFile: false, logLevel: 'silent',
      server: { ...localServer, port }, optimizeDeps: { noDiscovery: true } })
    try { await expect(frontend.listen()).rejects.toThrow(/already in use/) }
    finally { await frontend.close(); await close(occupied) }
  })
})
