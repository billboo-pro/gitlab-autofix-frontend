// Browser origins are public build configuration, never API destinations.
export const LOCAL_BROWSER_ORIGINS = Object.freeze(['http://localhost:5173', 'http://127.0.0.1:5173'])

export type AdapterMode = 'fixtures' | 'backend'
export interface DashboardBuildInfo {
  readonly format_version: 1
  readonly app: 'gitlab-autofix-monitoring'
  readonly adapter: AdapterMode
  readonly package_version: string
  readonly build_mode: string
  readonly build_id: string
  readonly source_sha256: string
  readonly contract_sha256: string
  readonly node_version: string
  readonly allowed_browser_origins: readonly string[]
}

export function configuredBrowserOrigins(privateOrigin?: string): readonly string[] {
  if (privateOrigin && !privateOrigin.startsWith('https://')) throw new Error('The configured private browser origin must use HTTPS.')
  return validateBrowserOrigins([...LOCAL_BROWSER_ORIGINS, ...(privateOrigin ? [privateOrigin] : [])])
}

export function validateBrowserOrigins(origins: readonly string[]): readonly string[] {
  if (!Array.isArray(origins) || origins.length < 1 || origins.length > 3
      || !origins.includes(LOCAL_BROWSER_ORIGINS[0]) || new Set(origins).size !== origins.length) {
    throw new Error('Keep the local browser origin and at most one explicitly approved private HTTPS origin.')
  }
  let privateOrigins = 0
  for (const origin of origins) {
    const url = new URL(origin)
    const local = LOCAL_BROWSER_ORIGINS.includes(origin)
    const privateDns = url.hostname.includes('.') && !/^\d+(?:\.\d+){3}$/.test(url.hostname)
      && url.hostname.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    if (typeof origin !== 'string' || url.origin !== origin || url.hostname.includes('*')
        || (!local && (url.protocol !== 'https:' || !privateDns))
        || (url.port && Number(url.port) < 1)) {
      throw new Error('Browser origins must be exact local HTTP or approved HTTPS origins, without paths, credentials or wildcards.')
    }
    if (!local) privateOrigins++
  }
  if (privateOrigins > 1) throw new Error('Configure only the single approved private HTTPS origin.')
  return Object.freeze([...origins])
}
