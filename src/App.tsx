import { NavLink, Route, Routes } from 'react-router-dom'
import type { MonitoringClient } from './api/client'
import AuthProvider from './auth/AuthProvider'
import LoginScreen from './auth/LoginScreen'
import { useAuth } from './auth/useAuth'
import { ErrorNotice } from './ui/common'
import Overview from './screens/Overview'
import Issues from './screens/Issues'
import MergeRequests from './screens/MergeRequests'
import Jobs from './screens/Jobs'
import JobDetail from './screens/JobDetail'
import Budgets from './screens/Budgets'
import Receipts from './screens/Receipts'
import Actions from './screens/Actions'
import ActionDetail from './screens/ActionDetail'
import Settings from './screens/Settings'
import ModelsProvider from './data/ModelsProvider'
import ProjectsProvider from './data/ProjectsProvider'
import ControlsProvider from './controls/ControlsProvider'
import ControlOverlay from './controls/ControlOverlay'
import AutomationProvider from './controls/AutomationProvider'
import AutomationHold from './controls/AutomationHold'
import PipelineAutomationSwitch from './controls/PipelineAutomationSwitch'
import FixtureToolbar from './fixtures/FixtureToolbar'
import type { FixtureBackend } from './fixtures/backend'
import RouteFocus from './ui/RouteFocus'
import type { DashboardBuildInfo } from './public-config'
import { useMediaQuery } from './ui/viewport'

const destinations = [['/', 'Overview'], ['/issues', 'Issues'], ['/merge-requests', 'Owned MRs'], ['/jobs', 'Jobs'], ['/budgets', 'Budgets'], ['/receipts', 'Receipts'], ['/actions', 'Actions'], ['/settings', 'Settings']] as const

function SessionGate({ mode, fixture, buildInfo }: { mode: 'fixtures' | 'backend'; fixture?: FixtureBackend; buildInfo: DashboardBuildInfo }) {
  const auth = useAuth()
  const wide = useMediaQuery('(min-width: 768px)')
  if (!auth.session && auth.loading && !auth.revoked) return <main id="main-content" className="login-page"><p role="status">Connecting to the monitoring session…</p></main>
  if (!auth.session?.authenticated) return <LoginScreen demo={mode === 'fixtures'} demoCredentials={mode === 'fixtures' ? fixture?.credentials : undefined} />
  // Reset every operational view, cursor, log reader and evidence URL on an ID
  // change. Keep the controller outside this subtree for same-person recovery.
  const navigation = <nav aria-label="Primary" className={wide ? undefined : 'mobile-tabs'}>
    {destinations.map(([path, title]) => <NavLink end={path === '/'} key={path} to={path}>{title}</NavLink>)}
  </nav>
  return <div key={auth.session.operator!.id} className="app-shell">
    {wide && <aside className="sidebar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">A</span> Autofix</div>
      <p className="sidebar-caption">MONITORING</p>
      {navigation}
      <div className="sidebar-foot"><span className="status-dot" aria-hidden="true" /> {mode === 'fixtures' ? 'Isolated demo' : 'Authenticated dashboard'}<br /><span className="muted">Same-origin API</span>
        <div className="small muted mt-2" title={buildInfo.build_id}>Build {buildInfo.build_id.slice(0, 23)} · {buildInfo.adapter}</div>
      </div>
    </aside>}
    <div className="workspace">
      <header className="topbar"><span>GitLab Autofix <span className="muted">/ operator workspace</span>
        {!wide && <span className="block small muted" title={buildInfo.build_id}>Build {buildInfo.build_id.slice(0, 23)} · {buildInfo.adapter}</span>}</span>
        <div className="toolbar"><span className="small">{auth.session.operator?.username}</span>
          <button type="button" disabled={auth.pending} onClick={() => { void auth.logout() }}>Log out</button></div>
      </header>
      <main id="main-content" className="page-content" tabIndex={-1}>
        <RouteFocus />
        {auth.stale && <p className="notice warn" role="status">Session connection stale / disconnected. Retained data is not current; controls are paused.</p>}
        {auth.error && <ErrorNotice error={auth.error} />}
        <AutomationProvider><AutomationHold /><PipelineAutomationSwitch /><ControlOverlay />
        <ProjectsProvider><ModelsProvider><Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/issues" element={<Issues />} />
          <Route path="/merge-requests" element={<MergeRequests />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:jobId" element={<JobDetail />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/receipts" element={<Receipts />} />
          <Route path="/actions" element={<Actions />} />
          <Route path="/actions/:actionId" element={<ActionDetail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<><h1>Page not found</h1><NavLink to="/">Return to Overview</NavLink></>} />
        </Routes></ModelsProvider></ProjectsProvider></AutomationProvider>
      </main>
    </div>
    {!wide && navigation}
  </div>
}

export default function App({ client, mode, fixture, buildInfo = __AUTOFIX_BUILD_INFO__ }: {
  client: MonitoringClient; mode: 'fixtures' | 'backend'; fixture?: FixtureBackend; buildInfo?: DashboardBuildInfo
}) {
  return <AuthProvider client={client}><ControlsProvider>
    <a href="#main-content" className="skip-link">Skip to content</a>
    {mode === 'fixtures' && <div className="demo-banner" role="region" aria-label="Fixture mode"><strong>Demo — no backend controls.</strong> Isolated fixture data; no real automation or credentials.
      {fixture && <FixtureToolbar backend={fixture} />}</div>}
    <SessionGate mode={mode} fixture={fixture} buildInfo={buildInfo} />
  </ControlsProvider></AuthProvider>
}
