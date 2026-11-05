import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { Badge, QueryStatus, Timestamp } from '../ui/common'
import AvailabilityNotice from './AvailabilityNotice'
import { LogFollower } from './log-follower'

function Stream({ jobId, position }: { jobId: number; position: 'tail' | 'beginning' }) {
  const { client } = useAuth()
  const reader = useMemo(() => new LogFollower(client, jobId, position), [client, jobId, position])
  useEffect(() => () => reader.clear(), [reader])
  const load = useCallback((signal: AbortSignal) => reader.read(signal), [reader])
  const query = usePolling(load)
  const view = query.data
  const invalidStream = query.error?.code === 'log_generation_changed' || query.error?.status === 410
  return <>
    <QueryStatus query={query} label="logs" />
    {query.error?.code === 'log_generation_changed' && <p className="notice warn">Log generation changed. The previous displayed stream was cleared. The next read restarts at the selected initial position.</p>}
    {query.error?.status === 410 && <p className="notice warn">Expired log content is unavailable. Recorded job/check/publication claims remain unchanged.</p>}
    {view && <>
      <AvailabilityNotice value={view.chunk.availability} />
      <div className="toolbar small mb-3"><span>Capture:</span><Badge value={view.chunk.capture_state} /><span className="muted">Generation: {view.chunk.generation ?? 'Not recorded'}</span></div>
      {view.generationChanged && <p className="notice warn">Log generation changed — the previous displayed stream was cleared; this is a newly initialized stream.</p>}
      {view.chunk.capture_state === 'capped' && <p className="notice warn">Capture capped. Some output was not retained; this is not proof of inactivity or completion.</p>}
      {view.chunk.truncated_before && <p className="small muted">Earlier output is not included in this read.</p>}
      {view.displayCapped && <p className="notice warn">Display buffer capped at 256 KiB (UTF-8). Older displayed text was dropped; restart from the beginning to inspect again.</p>}
      {view.chunk.availability === 'available' && !invalidStream && <pre role="region" aria-label="Job log text" tabIndex={0}>{view.displayText || 'No new display-safe output.'}</pre>}
      <dl className="facts mt-4"><div><dt>Last process output</dt><dd><Timestamp value={view.chunk.last_output_at} /></dd></div>
        <div><dt>Latest log read observed at</dt><dd><Timestamp value={view.chunk.observed_at} /></dd></div>
        <div><dt>Content expires at</dt><dd><Timestamp value={view.chunk.expires_at} /></dd></div></dl>
      {view.atEnd && <p className="small muted mt-4 mb-0">End of retained stream — no continuation is available. Restart to make a new read.</p>}
    </>}
  </>
}

export default function Logs({ jobId }: { jobId: number }) {
  const { session } = useAuth()
  const [position, setPosition] = useState<'tail' | 'beginning'>('tail')
  const [read, setRead] = useState(0)
  return <section className="card mb-6" aria-labelledby="logs-heading"><div className="card-heading"><h2 id="logs-heading">Incremental logs</h2><span className="small muted">Display-safe text · ≤64 KiB per read</span></div>
    <div className="p-5"><div className="toolbar mb-4"><label>Log initial position<select value={position} onChange={(event) => setPosition(event.target.value as typeof position)}>
      <option value="tail">Latest tail</option><option value="beginning">Beginning</option></select></label>
      <button type="button" onClick={() => setRead((value) => value + 1)}>Restart log read</button></div>
      <Stream key={`${session?.operator?.id}:${position}:${read}`} jobId={jobId} position={position} />
      <p className="small muted mt-4 mb-0">Log activity is not proof of useful progress. Private raw agent/reasoning streams are not exposed.</p>
    </div>
  </section>
}
