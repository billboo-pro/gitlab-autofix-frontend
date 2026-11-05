import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { Badge, QueryStatus, Timestamp } from '../ui/common'
import JobsTable from '../ui/JobsTable'
import ManualStart from '../controls/ManualStart'
import { elapsedAt } from '../ui/format'
import { useAutomation } from '../controls/useAutomation'

export default function Overview() {
  const { client } = useAuth()
  const loadOverview = useCallback((signal: AbortSignal) => client.overview(signal), [client])
  const loadAttention = useCallback((signal: AbortSignal) => client.jobs({ attention: 'unacknowledged', lifecycle: 'finished', limit: 50 }, signal), [client])
  const overview = usePolling(loadOverview)
  const { health } = useAutomation()
  const attention = usePolling(loadAttention)
  const data = overview.data
  const capacity = health.data

  return <>
    <div className="page-heading"><div><p className="eyebrow">AUTOMATION MONITORING</p><h1>Overview</h1>
      <p className="muted">Current activity, operational capacity and work requiring your attention.</p></div>
      <span className="badge">2-second polling · local only</span></div>
    <QueryStatus query={overview} label="overview" />
    <ManualStart stale={overview.stale || !overview.data || !!overview.error} dryRun={data?.dry_run ?? null} />
    {data && <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>Service mode: <Badge value={data.dry_run ? 'dry_run' : 'live'} tone={data.dry_run ? undefined : 'warn'} /> <span className="muted">Backend-owned; no per-request override.</span></span>
        <span className="muted">Observed: <Timestamp value={data.observed_at} /></span>
      </div>
      <dl className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-5">
        <div className="stat"><dt>Queued</dt><dd>{data.health.queued_jobs}<span className="block text-xs font-normal"><Link to="/jobs?lifecycle=queued">View queue</Link></span></dd></div>
        <div className="stat"><dt>Running</dt><dd>{data.health.running_jobs}<span className="block text-xs font-normal"><Link to="/jobs?lifecycle=running">View active jobs</Link></span></dd></div>
        <div className="stat"><dt>Available slots</dt><dd>{data.health.available_slots ?? 'Unknown'}<span className="block text-xs font-normal text-muted">Admission snapshot</span></dd></div>
        <div className="stat"><dt>Available memory</dt><dd>{data.health.available_memory_mb?.toLocaleString('en-US') ?? 'Unknown'} <span className="text-sm font-normal">MB</span><span className="block text-xs font-normal text-muted">Current estimate</span></dd></div>
        <div className="stat"><dt>Unseen attention</dt><dd>{data.unacknowledged_attention_count}<span className="block text-xs font-normal text-muted">{data.total_attention_count} total require review</span></dd></div>
      </dl>
    </>}
    <section className="card mb-6" aria-labelledby="health-heading">
      <div className="card-heading"><h2 id="health-heading">Health &amp; capacity snapshot</h2>{capacity && <Badge value={capacity.status} tone={capacity.status === 'healthy' ? 'good' : 'warn'} />}</div>
      <div className="p-5"><QueryStatus query={health} label="health" />
        {capacity && <><dl className="facts lg:grid-cols-3">
          <div><dt>Receiver liveness</dt><dd>{capacity.receiver_alive === null ? 'Unknown' : capacity.receiver_alive ? 'Alive' : 'Not alive'}</dd></div>
          <div><dt>Worker threads alive / expected</dt><dd>{capacity.worker_threads_alive} / {capacity.worker_threads_expected}</dd></div>
          <div><dt>Runtime heartbeat</dt><dd><Timestamp value={capacity.housekeeping_heartbeat_at} /></dd></div>
          <div><dt>Oldest queued at</dt><dd><Timestamp value={capacity.oldest_queued_at} /></dd></div>
          <div><dt>Oldest queued age (as of snapshot)</dt><dd>{elapsedAt(capacity.oldest_queued_at, capacity.observed_at)}</dd></div>
          <div><dt>Capacity observed at</dt><dd><Timestamp value={capacity.capacity_observed_at} /></dd></div>
          <div><dt>Health observed at</dt><dd><Timestamp value={capacity.observed_at} /></dd></div>
        </dl>{capacity.limitations.map((text, index) => <p key={index} className="small muted mt-4 mb-0">{text}</p>)}</>}
      </div>
    </section>
    {data && <div className="mb-6 grid gap-6">
      <section className="card" aria-labelledby="queue-heading"><div className="card-heading"><h2 id="queue-heading">Queue</h2><Link className="small" to="/jobs?lifecycle=queued">All queued jobs →</Link></div>
        <JobsTable jobs={data.active_jobs.filter((job) => job.lifecycle === 'queued')} caption="Queued jobs" /></section>
      <section className="card" aria-labelledby="running-heading"><div className="card-heading"><h2 id="running-heading">Active jobs</h2><Link className="small" to="/jobs?lifecycle=running">All running jobs →</Link></div>
        <JobsTable jobs={data.active_jobs.filter((job) => job.lifecycle === 'running')} caption="Running jobs" /></section>
      {data.active_jobs_truncated && <p className="notice warn">The overview active-job sample is truncated. Open the filtered job history for more.</p>}
    </div>}
    <section className="card mb-6" aria-labelledby="attention-heading"><div className="card-heading"><h2 id="attention-heading">Needs your attention</h2><Link className="small" to="/jobs?attention=unacknowledged">All unseen items →</Link></div>
      <div className="p-5 pb-0"><p className="small muted">Acknowledgment means seen, not resolved. Blockers and execution outcomes remain unchanged.</p><QueryStatus query={attention} label="attention" /></div>
      {attention.data && <JobsTable jobs={attention.data.items} caption="Unseen attention jobs" acknowledge stale={attention.stale || !!attention.error} />}
      {attention.data?.next_cursor && <p className="p-5 small"><Link to="/jobs?attention=unacknowledged">More attention items →</Link></p>}
    </section>
    {data && <section className="card" aria-labelledby="recent-heading"><div className="card-heading"><h2 id="recent-heading">Recent jobs</h2><Link className="small" to="/jobs">Job history →</Link></div>
      <JobsTable jobs={data.recent_jobs} caption="Recent jobs" /></section>}
  </>
}
