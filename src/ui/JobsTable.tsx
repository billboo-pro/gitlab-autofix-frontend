import { Link } from 'react-router-dom'
import type { Schema } from '../api/types'
import { Badge, Empty, Timestamp } from './common'
import { useAuth } from '../auth/useAuth'
import { useControls } from '../controls/useControls'
import { useAutomation } from '../controls/useAutomation'

export default function JobsTable({ jobs, caption, acknowledge = false, stale = false }: {
  jobs: Schema<'JobSummary'>[]; caption: string; acknowledge?: boolean; stale?: boolean
}) {
  const auth = useAuth()
  const { controller } = useControls()
  const automation = useAutomation()
  if (!jobs.length) return <Empty>No {caption.toLowerCase()}.</Empty>
  return <div className="table-scroll" role="region" aria-label={`${caption} scrollable table`} tabIndex={0}>
    <table className="data-table">
      <caption>{caption}</caption>
      <thead><tr><th scope="col">Job / requested resource</th><th scope="col">Lifecycle</th><th scope="col">Execution outcome</th><th scope="col">Observed phase</th><th scope="col">Attention</th><th scope="col">Queued / created (UTC)</th>{acknowledge && <th scope="col">Seen action</th>}</tr></thead>
      <tbody>{jobs.map((job) => <tr key={job.id}>
        <td><Link className="font-semibold" to={`/jobs/${job.id}`}>Job #{job.id}</Link>
          <div className="max-w-72 font-medium">{job.context?.title ?? 'Historical title not recorded'}</div>
          <div className="small muted">{job.context?.project_path ?? (job.project_id ? `Project #${job.project_id}` : 'Project not recorded')}
            {job.resource && ` · ${job.resource.resource_type === 'issue' ? '#' : '!'}${job.resource.resource_iid}`}</div>
        </td>
        <td><Badge value={job.lifecycle} />{job.cancel_requested && <div className="small muted">Cancellation requested</div>}</td>
        <td>{job.outcome ? <Badge value={job.outcome} tone={job.outcome === 'needs_human' || job.outcome === 'canceled' ? 'warn' : undefined} /> : <span className="muted">Not terminal</span>}</td>
        <td><Badge value={job.progress.phase} /><div className="small muted">Last output: <Timestamp value={job.progress.last_output_at} /></div></td>
        <td>{job.attention.requires_human_review === true
          ? <span className="text-warning">{job.attention.acknowledged ? 'Seen · review still required' : 'Unseen · review required'}</span>
          : <span className="muted">{job.attention.requires_human_review === false ? 'Not required' : 'Unknown'}</span>}</td>
        <td className="small"><Timestamp value={job.created_at} /></td>
        {acknowledge && <td>{job.lifecycle === 'finished' && job.attention.requires_human_review === true && <button type="button" aria-label={`Mark seen: job #${job.id}`}
          disabled={!automation.changesAllowed || stale || auth.stale || auth.pending || controller.blocked || job.attention.acknowledged}
          onClick={() => controller.begin({ kind: 'acknowledge', jobId: job.id }, 'Mark attention seen', 'Seen, not resolved. The outcome, blocker, budget and evidence remain unchanged.', 'Mark seen', true)}>Mark seen</button>}</td>}
      </tr>)}</tbody>
    </table>
  </div>
}
