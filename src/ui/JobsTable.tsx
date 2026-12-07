import { Link } from 'react-router-dom'
import type { Schema } from '../api/types'
import { Badge, Empty, Timestamp } from './common'
import { lifecycleMeaning } from './job-status'
import { useAuth } from '../auth/useAuth'
import { useControls } from '../controls/useControls'
import { useAutomation } from '../controls/useAutomation'
import { useMediaQuery } from './viewport'

function UsageLine({ usage }: { usage: Schema<'UsageSummary'> | null | undefined }) {
  if (!usage) return null
  const cost = usage.cost_status === 'observed' && usage.estimated_cost_usd !== null
    ? `$${usage.estimated_cost_usd.toFixed(usage.estimated_cost_usd < 0.01 ? 4 : 2)}`
    : 'Cost unavailable'
  return <div className="small muted">{cost} · {usage.steps_used} steps</div>
}

function JobMeaning({ job }: { job: Schema<'JobSummary'> }) {
  const meaning = lifecycleMeaning({
    lifecycle: job.lifecycle,
    outcome: job.outcome,
    phase: job.progress.phase,
    externalReviewPending: job.external_review_pending === true,
  })
  return meaning ? <p className="small muted m-0">{meaning}</p> : null
}

export default function JobsTable({ jobs, caption, acknowledge = false, stale = false }: {
  jobs: Schema<'JobSummary'>[]; caption: string; acknowledge?: boolean; stale?: boolean
}) {
  const auth = useAuth()
  const { controller } = useControls()
  const automation = useAutomation()
  const wide = useMediaQuery('(min-width: 768px)')
  const seenAction = (job: Schema<'JobSummary'>) => acknowledge && job.lifecycle === 'finished' && job.attention.requires_human_review === true
    ? <button type="button" aria-label={`Mark seen: job #${job.id}`}
      disabled={!automation.changesAllowed || stale || auth.stale || auth.pending || controller.blocked || job.attention.acknowledged}
      onClick={() => controller.begin({ kind: 'acknowledge', jobId: job.id }, 'Mark attention seen', 'Seen, not resolved. The outcome, blocker, budget and evidence remain unchanged.', 'Mark seen', true)}>Mark seen</button>
    : null
  if (!jobs.length) return <Empty>No {caption.toLowerCase()}.</Empty>
  if (!wide) return <ul className="job-cards" role="list" aria-label={caption}>
    {jobs.map((job) => <li key={job.id} className="job-card" aria-label={`Job #${job.id}`}>
      <div className="job-card-heading"><Link className="font-semibold" to={`/jobs/${job.id}`}>Job #{job.id}</Link><Badge value={job.lifecycle} /></div>
      <p className="job-card-title">{job.context?.title ?? 'Historical title not recorded'}</p>
      <dl className="job-card-status">
        <div><dt>Execution outcome</dt><dd>{job.outcome ? <Badge value={job.outcome} tone={job.outcome === 'needs_human' || job.outcome === 'canceled' ? 'warn' : undefined} /> : <span className="muted">Not terminal</span>}</dd></div>
        <div><dt>Attention</dt><dd>{job.attention.requires_human_review === true
          ? <span className="text-warning">{job.attention.acknowledged ? 'Seen · review still required' : 'Unseen · review required'}</span>
          : <span className="muted">{job.attention.requires_human_review === false ? 'Not required' : 'Unknown'}</span>}</dd></div>
      </dl>
      <p className="small muted">{job.context?.project_path ?? (job.project_id ? `Project #${job.project_id}` : 'Project not recorded')}
        {job.resource && ` · ${job.resource.resource_type === 'issue' ? '#' : '!'}${job.resource.resource_iid}`}</p>
      <div className="small muted">Observed phase: <Badge value={job.progress.phase} />{job.cancel_requested && <p>Cancellation requested</p>}</div>
      <JobMeaning job={job} />
      <div className="small muted" title={job.model_selection?.model ?? undefined}>Fixing model: <code>{job.model_selection?.name ?? job.model_selection?.model ?? 'Not recorded'}</code></div>
      <UsageLine usage={job.usage} />
      <p className="small muted">Queued / created (UTC): <Timestamp value={job.created_at} /><br />Last output: <Timestamp value={job.progress.last_output_at} /></p>
      {seenAction(job)}
    </li>)}
  </ul>
  return <div className="table-scroll" role="region" aria-label={`${caption} scrollable table`} tabIndex={0}>
    <table className="data-table">
      <caption>{caption}</caption>
      <thead><tr><th scope="col">Job / requested resource</th><th scope="col">Lifecycle</th><th scope="col">Execution outcome</th><th scope="col">Observed phase</th><th scope="col">Attention</th><th scope="col">Queued / created (UTC)</th>{acknowledge && <th scope="col">Seen action</th>}</tr></thead>
      <tbody>{jobs.map((job) => <tr key={job.id}>
        <td><Link className="font-semibold" to={`/jobs/${job.id}`}>Job #{job.id}</Link>
          <div className="max-w-72 font-medium">{job.context?.title ?? 'Historical title not recorded'}</div>
          <div className="small muted">{job.context?.project_path ?? (job.project_id ? `Project #${job.project_id}` : 'Project not recorded')}
            {job.resource && ` · ${job.resource.resource_type === 'issue' ? '#' : '!'}${job.resource.resource_iid}`}</div>
          <div className="small muted" title={job.model_selection?.model ?? undefined}>Fixing model: <code>{job.model_selection?.name ?? job.model_selection?.model ?? 'Not recorded'}</code></div>
        </td>
        <td><Badge value={job.lifecycle} />{job.cancel_requested && <div className="small muted">Cancellation requested</div>}<JobMeaning job={job} /></td>
        <td>{job.outcome ? <Badge value={job.outcome} tone={job.outcome === 'needs_human' || job.outcome === 'canceled' ? 'warn' : undefined} /> : <span className="muted">Not terminal</span>}<UsageLine usage={job.usage} /></td>
        <td><Badge value={job.progress.phase} /><div className="small muted">Last output: <Timestamp value={job.progress.last_output_at} /></div></td>
        <td>{job.attention.requires_human_review === true
          ? <span className="text-warning">{job.attention.acknowledged ? 'Seen · review still required' : 'Unseen · review required'}</span>
          : <span className="muted">{job.attention.requires_human_review === false ? 'Not required' : 'Unknown'}</span>}</td>
        <td className="small"><Timestamp value={job.created_at} /></td>
        {acknowledge && <td>{seenAction(job)}</td>}
      </tr>)}</tbody>
    </table>
  </div>
}
