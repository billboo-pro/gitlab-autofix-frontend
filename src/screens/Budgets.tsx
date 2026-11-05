import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { Empty, QueryStatus, Timestamp } from '../ui/common'
import ProjectSelect from '../ui/ProjectSelect'
import BudgetControl from '../controls/BudgetControl'

function LookupForm({ params, onApply }: { params: URLSearchParams; onApply: (params: URLSearchParams) => void }) {
  const [project, setProject] = useState(params.get('project_id') ?? '')
  const [mr, setMr] = useState(params.get('mr_iid') ?? '')
  const [error, setError] = useState<string | null>(null)
  return <div className="card p-5 mb-6"><form onSubmit={(event) => {
    event.preventDefault()
    const projectId = parseId(project)
    const mrId = parseId(mr)
    if (projectId === null || mrId === null) { setError('Choose a project and enter a positive JavaScript-safe MR number.'); return }
    setError(null)
    onApply(new URLSearchParams({ project_id: String(projectId), mr_iid: String(mrId) }))
  }}><div className="min-w-60 grow"><ProjectSelect value={project} onChange={setProject} /></div>
    <label className="grow">MR number (IID)<input name="mr_iid" type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} required value={mr} onChange={(event) => setMr(event.target.value)} /></label>
    <button type="submit" className="primary">Look up budget</button></form>
    {error && <p className="notice danger mt-4 mb-0" role="alert">{error}</p>}
  </div>
}

function BudgetSnapshot({ projectId, mrId }: { projectId: number; mrId: number }) {
  const { client } = useAuth()
  const load = useCallback((signal: AbortSignal) => client.budget(projectId, mrId, signal), [client, projectId, mrId])
  const query = usePolling(load)
  const budget = query.data
  return <>
    <QueryStatus query={query} label="attempt budget" />
    {budget && <section className="card" aria-labelledby="budget-heading"><div className="card-heading"><h2 id="budget-heading">Attempt budget · Project #{budget.project_id} / MR !{budget.mr_iid}</h2>
      <span className="small muted">Observed: <Timestamp value={budget.observed_at} /></span></div><div className="p-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-5">
        <div className="stat"><dt>Attempts used</dt><dd>{budget.attempts_used}</dd></div>
        <div className="stat"><dt>Configured limit</dt><dd>{budget.attempt_limit}</dd></div>
        <div className="stat"><dt>Remaining attempts</dt><dd>{budget.remaining_attempts}</dd></div>
      </dl>
      <p className={`notice ${budget.can_reset ? '' : 'warn'}`}>{budget.can_reset ? 'Reset available; the command rechecks guards.' : 'Reset blocked by known active work.'}</p>
      {budget.blocking_job_ids.length > 0 && <p>Known blocking jobs: {budget.blocking_job_ids.map((id) => <Link key={id} className="inline-link" to={`/jobs/${id}`}>Job #{id}</Link>)}</p>}
      {budget.blocking_jobs_truncated && <p className="notice warn">Blocking-job references are truncated. The backend guard remains authoritative.</p>}
      <p className="small muted">Zero local attempts does not prove that the MR exists or is eligible. Counts do not authorize a repair.</p>
      <p className="small muted mb-0">Resetting preserves job history and pipeline claims, refunds no work and starts no run. Unrelated unresolved issue work is not guessed into MR associations.</p>
      <BudgetControl budget={budget} stale={query.stale || !!query.error} />
    </div></section>}
  </>
}

export default function Budgets() {
  const [params, setParams] = useSearchParams()
  const projectId = parseId(params.get('project_id'))
  const mrId = parseId(params.get('mr_iid'))
  const invalid = [...params.keys()].some((name) => !['project_id', 'mr_iid'].includes(name) || params.getAll(name).length !== 1)
    || (params.size > 0 && (projectId === null || mrId === null))
  return <>
    <div className="page-heading"><div><p className="eyebrow">ATTEMPT ACCOUNTING</p><h1>Budgets</h1><p className="muted">Look up one MR's local attempt budget. There is no budget catalogue.</p></div></div>
    <LookupForm key={params.toString()} params={params} onApply={setParams} />
    {invalid ? <p className="notice danger" role="alert">Invalid budget lookup. Use project_id and mr_iid as positive safe integer identifiers.</p>
      : projectId !== null && mrId !== null ? <BudgetSnapshot key={`${projectId}:${mrId}`} projectId={projectId} mrId={mrId} />
        : <Empty>Select a configured project and an MR number, or use a known-MR shortcut from job details.</Empty>}
  </>
}
