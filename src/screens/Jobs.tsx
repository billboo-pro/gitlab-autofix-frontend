import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { JobFilters } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { useCursorPage } from '../data/useCursorPage'
import { QueryStatus } from '../ui/common'
import FilterForm from '../ui/FilterForm'
import { jobFields, readFilters } from '../ui/filter-fields'
import JobsTable from '../ui/JobsTable'
import Pagination from '../ui/Pagination'

function History({ filters }: { filters: JobFilters }) {
  const { client } = useAuth()
  const page = useCursorPage()
  const load = useCallback((signal: AbortSignal) => client.jobs({ ...filters, cursor: page.cursor }, signal), [client, filters, page.cursor])
  const query = usePolling(load)
  return <><QueryStatus query={query} label="job history" />
    {query.data && <div className="card"><JobsTable jobs={query.data.items} caption="Job history" /></div>}
    <Pagination query={query} page={page} />
  </>
}

export default function Jobs() {
  const [params, setParams] = useSearchParams()
  const parsed = useMemo(() => readFilters(params, jobFields), [params])
  return <>
    <div className="page-heading"><div><p className="eyebrow">EXECUTION HISTORY</p><h1>Jobs</h1>
      <p className="muted">Recorded context and outcomes. A finished job is not necessarily a successful repair.</p></div></div>
    <FilterForm key={`filters:${params}`} params={params} fields={jobFields} onApply={setParams} />
    <p className="small muted">Dates filter queued/created time, not agent launch or finish. Resource filters use recorded original, resolved or published associations.</p>
    {parsed.error ? <p className="notice danger" role="alert">{parsed.error}</p>
      : <History key={`results:${params}`} filters={parsed.values as JobFilters} />}
  </>
}
