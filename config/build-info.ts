import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'
import type { AdapterMode, DashboardBuildInfo } from '../src/public-config.ts'

const sha256 = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')

export function createBuildInfo(root: string, adapter: AdapterMode, mode: string, origins: readonly string[]): DashboardBuildInfo {
  const sources: [string, string][] = []
  function inventory(path: string) {
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) throw new Error('Release source inventory cannot silently follow a symbolic link.')
    if (stat.isDirectory()) {
      for (const entry of readdirSync(path).sort()) inventory(resolve(path, entry))
    } else if (stat.isFile()) sources.push([relative(root, path).split(sep).join('/'), sha256(readFileSync(path))])
  }
  for (const entry of ['src', 'config', 'public', 'scripts', 'index.html', 'package.json', 'pnpm-lock.yaml',
    'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json']) {
    const path = resolve(root, entry)
    if (existsSync(path)) inventory(path)
  }
  sources.sort(([a], [b]) => a.localeCompare(b, 'en'))
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }
  const identity = {
    format_version: 1 as const, app: 'gitlab-autofix-monitoring' as const, adapter,
    package_version: pkg.version, build_mode: mode,
    source_sha256: sha256(JSON.stringify(sources)),
    contract_sha256: sha256(readFileSync(resolve(root, 'docs/v2-monitoring-openapi.json'))),
    node_version: process.version, allowed_browser_origins: origins,
  }
  return Object.freeze({ ...identity, build_id: `sha256-${sha256(JSON.stringify(identity))}` })
}

export function buildInfoPlugin(info: DashboardBuildInfo): Plugin {
  return {
    name: 'autofix-build-identity',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files: Record<string, string> = {}
        for (const [name, output] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
          const content = output.type === 'chunk' ? output.code : output.source
          files[name] = sha256(content)
        }
        this.emitFile({ type: 'asset', fileName: 'build-info.json', source: `${JSON.stringify({ ...info, files }, null, 2)}\n` })
      },
    },
  }
}
