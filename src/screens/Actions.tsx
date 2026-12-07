import { useCallback, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ActionFilters } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { useCursorPage } from '../data/useCursorPage'
import { usePolling } from '../data/usePolling'
import { Badge, Empty, QueryStatus, Timestamp } from '../ui/common'
import FilterForm from '../ui/FilterForm'
import { actionFields, readFilters } from '../ui/filter-fields'
import Pagination from '../ui/Pagination'

function History({ filters }: { filters: ActionFilters }) {
  const { client } = useAuth()
  const page = useCursorPage()
  const load = useCallback((signal: AbortSignal) => client.actions({ ...filters, cursor: page.cursor }, signal), [client, filters, page.cursor])
  const query = usePolling(load)
  return <><QueryStatus query={query} label="operator actions" />
    {query.data && (query.data.items.length ? <div className="card table-scroll" role="region" aria-label="Action history scrollable table" tabIndex={0}>
      <table className="data-table"><caption>Operator action history</caption><thead><tr><th scope="col">Action / requested (UTC)</th><th scope="col">Kind / state</th><th scope="col">Actor</th><th scope="col">Requested resource</th><th scope="col">Recorded effect</th><th scope="col">Matching replays</th></tr></thead>
        <tbody>{query.data.items.map((action) => <tr key={action.id}>
          <td><Link className="font-semibold" to={`/actions/${encodeURIComponent(action.id)}`}>Action {action.id.slice(0, 8)}</Link><div className="small muted"><Timestamp value={action.requested_at} /></div></td>
          <td><Badge value={action.kind} /><div className="mt-2"><Badge value={action.state} tone={action.state === 'interrupted' || action.state === 'rejected' ? 'warn' : undefined} /></div></td>
          <td>{action.actor.label}<div className="small muted">{action.actor.kind.replaceAll('_', ' ')}</div></td>
           <td>{action.requested_resource ? <>Project #{action.requested_resource.project_id}<div className="small muted">{action.requested_resource.resource_type === 'issue' ? 'Issue #' : 'MR !'}{action.requested_resource.resource_iid}</div></> : action.kind === 'set_default_model' ? 'Shared application setting' : 'Not recorded'}
            {action.job_id && <div><Link to={`/jobs/${action.job_id}`}>Job #{action.job_id}</Link></div>}</td>
          <td className="max-w-80"><Badge value={action.result.effect} /><div className="small whitespace-pre-wrap break-words mt-2">{action.result.message}</div></td>
          <td>{action.replay_count}</td>
        </tr>)}</tbody>
      </table></div> : <Empty>No operator actions match these filters.</Empty>)}
    <Pagination query={query} page={page} />
  </>
}

export default function Actions() {
  const [params, setParams] = useSearchParams()
  const parsed = useMemo(() => readFilters(params, actionFields), [params])
  return <><div className="page-heading"><div><p className="eyebrow">OPERATOR AUDIT</p><h1>Actions</h1><p className="muted">Logical requests from the dashboard and local CLI, including refusals and interruptions.</p></div></div>
    <p className="notice mb-6">Action results describe control effects, not job execution outcomes. Matching transport retries are one logical action; credentials and idempotency secrets are not exposed.</p>
    <FilterForm key={`filters:${params}`} params={params} fields={actionFields} onApply={setParams} />
    {parsed.error ? <p className="notice danger" role="alert">{parsed.error}</p> : <History key={`results:${params}`} filters={parsed.values as ActionFilters} />}
  </>
}
