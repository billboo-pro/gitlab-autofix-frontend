import { useCallback, useId } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { Badge, QueryStatus, Timestamp } from './common'

export default function LinkedJob({ id }: { id: number }) {
  const { client } = useAuth()
  const heading = useId()
  const load = useCallback((signal: AbortSignal) => client.job(id, signal), [client, id])
  const query = usePolling(load)
  return <section className="card mt-6" aria-labelledby={heading}><div className="card-heading"><h2 id={heading}>Linked job</h2><Link to={`/jobs/${id}`}>Job #{id} · evidence &amp; logs →</Link></div><div className="p-5">
    <QueryStatus query={query} label="linked job" />
    {query.data && <dl className="facts"><div><dt>Current observed lifecycle</dt><dd><Badge value={query.data.job.lifecycle} /></dd></div>
      <div><dt>Execution outcome</dt><dd>{query.data.job.outcome ? <Badge value={query.data.job.outcome} /> : 'Not terminal'}</dd></div>
      <div><dt>Cancellation requested</dt><dd>{query.data.job.cancel_requested ? 'Yes — not proof of stopping' : 'No'}</dd></div>
      <div><dt>Snapshot observed at</dt><dd><Timestamp value={query.data.observed_at} /></dd></div></dl>}
    <p className="small muted mt-4 mb-0">The historical action result is not rewritten by this job's later outcome. Open job details for independent verification/publication; neither proves complete issue acceptance.</p>
  </div></section>
}
