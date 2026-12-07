import { useCallback, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { opaquePath } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { Badge, QueryStatus, Timestamp } from '../ui/common'
import LinkedJob from '../ui/LinkedJob'
import { useControls } from '../controls/useControls'

function Detail({ id }: { id: string }) {
  const { client } = useAuth()
  const load = useCallback((signal: AbortSignal) => client.action(id, signal), [client, id])
  const query = usePolling(load)
  const action = query.data?.action
  const { controller } = useControls()
  const state = action?.state
  useEffect(() => { if (state) controller.observe(id, state) }, [controller, id, state])
  return <><Link className="small" to="/actions">← Operator action history</Link>
    <div className="page-heading mt-4"><div><p className="eyebrow">OPERATOR ACTION</p><h1 className="break-all">Action {id.slice(0, 8)}</h1><code className="small muted break-all">{id}</code></div>
      {action && <Badge value={action.state} tone={action.state === 'rejected' || action.state === 'interrupted' ? 'warn' : undefined} />}</div>
    <QueryStatus query={query} label="operator action" />
    {action && <>
      <p className="notice mb-6">Queuing or requesting cancellation is not job completion. Acknowledgment means seen, not resolved. Budget resets start no work.</p>
      {action.state === 'interrupted' && <p className="notice warn mb-6">Interrupted action. A new deliberate request with a new key is required; this request must not be automatically replayed.</p>}
      {action.state === 'pending' && <p className="notice mb-6" role="status">The control is still processing. Following this action; no automatic resubmission.</p>}
      <section className="card mb-6" aria-labelledby="action-request-heading"><div className="card-heading"><h2 id="action-request-heading">Request &amp; actor</h2><Badge value={action.kind} /></div>
        <dl className="facts p-5 lg:grid-cols-3"><div><dt>Requested at</dt><dd><Timestamp value={action.requested_at} /></dd></div>
          <div><dt>Finished at</dt><dd><Timestamp value={action.finished_at} /></dd></div>
          <div><dt>Actor</dt><dd>{action.actor.label} · {action.actor.kind.replaceAll('_', ' ')}</dd></div>
          <div><dt>Actor reference</dt><dd><code>{action.actor.id ?? 'Not recorded'}</code></dd></div>
           <div><dt>Originally requested resource</dt><dd>{action.requested_resource ? <>Project #{action.requested_resource.project_id} · {action.requested_resource.resource_type === 'issue' ? 'Issue #' : 'MR !'}{action.requested_resource.resource_iid}</> : action.kind === 'set_default_model' ? 'Shared application setting' : 'Not recorded'}</dd></div>
          <div><dt>Matching replay count</dt><dd>{action.replay_count} · one action, not additional effects</dd></div>
        </dl></section>
      <section className="card" aria-labelledby="action-result-heading"><div className="card-heading"><h2 id="action-result-heading">Recorded action result</h2><Badge value={action.result.effect} /></div><div className="p-5">
        <p className="whitespace-pre-wrap break-words">{action.result.message}</p>
        <dl className="facts"><div><dt>Effect applied at</dt><dd><Timestamp value={action.result.applied_at} /></dd></div>
          {action.kind === 'set_default_model' && <>
            <div><dt>Historical default before → after</dt><dd><code>{action.result.default_model_before ?? 'Not recorded'}</code> → <code>{action.result.default_model_after ?? 'Not recorded'}</code></dd></div>
            <div><dt>Settings revision</dt><dd>{action.result.settings_revision ?? 'Not recorded'}</dd></div>
          </>}
          <div><dt>Reason code</dt><dd><code>{action.result.reason_code ?? 'Not recorded'}</code></dd></div>
          <div><dt>Historical attempts before → after</dt><dd>{action.result.attempts_before ?? 'Not recorded'} → {action.result.attempts_after ?? 'Not recorded'}</dd></div>
          <div><dt>Original seen time</dt><dd><Timestamp value={action.result.acknowledged_at} /></dd></div></dl>
        <p className="small muted mt-4 mb-0">Historical effect/refusal, not current job state or a promise of repair admission. Replayed results retain their original before/after values and seen time.</p>
      </div></section>
      {action.job_id !== null && <LinkedJob key={action.job_id} id={action.job_id} />}
      <p className="small muted mt-5">Snapshot observed: <Timestamp value={query.data!.observed_at} /></p>
    </>}
  </>
}

export default function ActionDetail() {
  const { actionId } = useParams()
  let valid = false
  try { if (actionId) { opaquePath(actionId); valid = true } } catch { /* Render a safe local validation state. */ }
  return valid && actionId ? <Detail key={actionId} id={actionId} />
    : <><h1>Invalid action reference</h1><p className="notice danger">Use an opaque action UUID. No action request was sent.</p><Link to="/actions">Action history</Link></>
}
