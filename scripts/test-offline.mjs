import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const guard = new URL('../config/forbid-listeners.mjs', import.meta.url).href
const vitest = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url))
const result = spawnSync(process.execPath, [vitest, 'run', '--config', 'vitest.offline.config.ts', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import=${guard}`.trim() },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
