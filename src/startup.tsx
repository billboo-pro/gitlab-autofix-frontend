import { StrictMode } from 'react'
import type { Root } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { MonitoringClient } from './api/client'
import { LOCAL_BROWSER_ORIGINS, validateBrowserOrigins } from './public-config'

function refuseOrigin(root: Pick<Root, 'render'>, heading: string, origins: readonly string[]) {
  root.render(<main className="login-page"><section className="login-card"><h1>{heading}</h1>
    <p>Open an explicitly configured dashboard browser origin. No API requests were sent.</p>
    <ul>{origins.map((origin) => <li key={origin}><a href={origin}>{origin}</a></li>)}</ul>
  </section></main>)
}

export async function startDashboard(root: Pick<Root, 'render'>, options: {
  origin: string; allowedOrigins: readonly string[]; mode: 'fixtures' | 'backend'
}) {
  let origins: readonly string[]
  try { origins = validateBrowserOrigins(options.allowedOrigins) }
  catch {
    refuseOrigin(root, 'Dashboard configuration invalid', LOCAL_BROWSER_ORIGINS)
    return
  }
  if (!origins.includes(options.origin)) {
    refuseOrigin(root, 'Dashboard origin not permitted', origins)
    return
  }
  if (options.mode !== __AUTOFIX_MODE__) {
    refuseOrigin(root, 'Dashboard configuration invalid', origins)
    return
  }
  // The compile-time condition removes the entire fixture adapter/credential
  // chunk from backend builds, rather than relying on a runtime prop.
  const fixture = __AUTOFIX_MODE__ === 'fixtures' ? (await import('./fixtures/backend')).createFixtureBackend({ browserOrigin: options.origin }) : undefined
  const client = new MonitoringClient(fixture?.fetch)
  root.render(<StrictMode><BrowserRouter><App client={client} mode={options.mode} fixture={fixture} /></BrowserRouter></StrictMode>)
}
