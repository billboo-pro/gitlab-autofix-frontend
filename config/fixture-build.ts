import { LOCAL_BROWSER_ORIGINS } from '../src/public-config.ts'
import type { DashboardBuildInfo } from '../src/public-config.ts'

// Explicitly simulated metadata, not release or deployment evidence.
const buildInfo: DashboardBuildInfo = {
  format_version: 1, app: 'gitlab-autofix-monitoring', adapter: 'fixtures',
  package_version: 'test-only', build_mode: 'fixtures', build_id: 'offline-fixture-tests',
  source_sha256: 'test-only', contract_sha256: 'test-only', node_version: 'test-only',
  allowed_browser_origins: LOCAL_BROWSER_ORIGINS,
}

export const fixtureBuildDefines = {
  __AUTOFIX_MODE__: JSON.stringify('fixtures'),
  __AUTOFIX_ALLOWED_ORIGINS__: JSON.stringify(LOCAL_BROWSER_ORIGINS),
  __AUTOFIX_BUILD_INFO__: JSON.stringify(buildInfo),
}
