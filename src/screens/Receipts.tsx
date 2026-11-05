import { useCallback, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ReceiptFilters } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { useCursorPage } from '../data/useCursorPage'
import { usePolling } from '../data/usePolling'
import { Badge, Empty, QueryStatus, Timestamp } from '../ui/common'
import FilterForm from '../ui/FilterForm'
import { readFilters, receiptFields } from '../ui/filter-fields'
import Pagination from '../ui/Pagination'

function History({ filters }: { filters: ReceiptFilters }) {
  const { client } = useAuth()
  const page = useCursorPage()
  const load = useCallback((signal: AbortSignal) => client.receipts({ ...filters, cursor: page.cursor }, signal), [client, filters, page.cursor])
  const query = usePolling(load)
  return <>
    <QueryStatus query={query} label="webhook receipts" />
    {query.data && (query.data.items.length ? <div className="card table-scroll" role="region" aria-label="Receipt history scrollable table" tabIndex={0}>
      <table className="data-table"><caption>Webhook receipt history</caption><thead><tr><th scope="col">Received (UTC)</th><th scope="col">Event / resource</th><th scope="col">Intake decision</th><th scope="col">Reason</th><th scope="col">Related work</th><th scope="col">Safe metadata</th></tr></thead>
        <tbody>{query.data.items.map((receipt) => <tr key={receipt.id}>
          <td className="small"><Timestamp value={receipt.received_at} /></td>
          <td><strong>{receipt.event_type ?? 'Event type not recorded'}</strong><div className="small muted">Project {receipt.project_id === null ? 'not recorded' : `#${receipt.project_id}`}
            {receipt.resource && ` · ${receipt.resource.resource_type === 'issue' ? '#' : '!'}${receipt.resource.resource_iid}`}</div></td>
          <td><Badge value={receipt.decision} tone={receipt.decision === 'ignored' || receipt.decision === 'invalid' ? 'warn' : undefined} /></td>
          <td className="max-w-80 whitespace-pre-wrap break-words">{receipt.reason ?? 'Reason not recorded'}</td>
          <td>{receipt.job_id ? <Link to={`/jobs/${receipt.job_id}`}>Job #{receipt.job_id}</Link> : <span className="muted">No observed job link</span>}</td>
          <td><details><summary>Details</summary><dl className="mt-3 space-y-3 text-xs">
            <div><dt className="muted">Receipt reference</dt><dd className="break-words"><code>{receipt.id}</code></dd></div>
            <div><dt className="muted">Stable reason code</dt><dd><code>{receipt.reason_code ?? 'Not recorded'}</code></dd></div>
            <div><dt className="muted">Observed pipeline ID</dt><dd>{receipt.pipeline_id ?? 'Not recorded'}</dd></div>
            <div><dt className="muted">Relationship semantics</dt><dd>Immutable observed job link; later manual pipeline claims do not rewrite it.</dd></div>
          </dl></details></td>
        </tr>)}</tbody>
      </table>
    </div> : <Empty>No webhook receipts match these filters.</Empty>)}
    <Pagination query={query} page={page} />
  </>
}

export default function Receipts() {
  const [params, setParams] = useSearchParams()
  const parsed = useMemo(() => readFilters(params, receiptFields), [params])
  return <>
    <div className="page-heading"><div><p className="eyebrow">WEBHOOK INTAKE</p><h1>Receipts</h1><p className="muted">Understand why authenticated deliveries admitted work, matched existing work or were declined.</p></div></div>
    <p className="notice mb-6">This feed covers deliveries passing application webhook authentication, not total public traffic or attack history. No raw webhook bodies, arbitrary headers or secrets.</p>
    <FilterForm key={`filters:${params}`} params={params} fields={receiptFields} onApply={setParams} />
    {parsed.error ? <p className="notice danger" role="alert">{parsed.error}</p> : <History key={`results:${params}`} filters={parsed.values as ReceiptFilters} />}
  </>
}
