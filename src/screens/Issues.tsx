import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Schema } from '../api/types'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { useSoleProject } from '../data/useSoleProject'
import { useControls } from '../controls/useControls'
import { useAutomation } from '../controls/useAutomation'
import JobControls from '../controls/JobControls'
import BanterProject from '../ui/BanterProject'
import ProjectSelect from '../ui/ProjectSelect'
import { Badge, Empty, QueryStatus, Timestamp, WebLink } from '../ui/common'

function SelectProject({ value, onSelect }: { value: string; onSelect: (value: string) => void }) {
  const [project, setProject] = useState(value)
  return <form className="card p-5 mb-6" onSubmit={(event) => {
    event.preventDefault()
    if (parseId(project) !== null) onSelect(project)
  }}><ProjectSelect value={project} onChange={setProject} /><button className="primary" type="submit">Show ready issues</button></form>
}

function IssueControls({ issue, stale, jobStale }: { issue: Schema<'ReadyIssue'>; stale: boolean; jobStale: boolean }) {
  const auth = useAuth()
  const automation = useAutomation()
  const { controller } = useControls()
  const disabled = stale || !issue.can_run || !automation.changesAllowed || auth.stale || auth.pending || controller.blocked
  return <>
    <button type="button" disabled={disabled} aria-label={`Queue fix: issue #${issue.issue_iid}`}
      onClick={() => controller.begin({ kind: 'start', resource: { project_id: issue.project_id, resource_type: 'issue', resource_iid: issue.issue_iid } },
        'Confirm Queue fix', `Request a fresh job for issue #${issue.issue_iid}. The backend rechecks assignment, readiness, scope and the current target before admitting work. This does not resume an old agent or release Automation Hold.`, 'Queue fix')}>Queue fix</button>
    {issue.run_block_reason && <p className="small muted mt-3 mb-0">{issue.run_block_reason}</p>}
    {issue.job && <JobControls job={issue.job} stale={jobStale} />}
  </>
}

function Inventory({ projectId, page, onPage }: { projectId: number; page: number; onPage: (page: number) => void }) {
  const { client } = useAuth()
  const load = useCallback((signal: AbortSignal) => client.readyIssues(projectId, page, signal), [client, projectId, page])
  const query = usePolling(load)
  const data = query.data
  const stale = query.stale || !!query.error || !data || data.stale
  return <>
    <QueryStatus query={query} label="ready issues" />
    {data && <>
      <p className={`notice mb-6 ${data.stale ? 'warn' : ''}`} role="status">{data.reason ?? 'Shared ready-issue metadata snapshot; controls independently recheck assignment, readiness and scope.'}
        <span className="block small mt-2">GitLab checked: <Timestamp value={data.gitlab_observed_at} /> · <Badge value={data.availability} /></span></p>
      {data.items.length === 0 ? <Empty>{data.availability === 'unavailable' ? 'No ready-issue snapshot is available. Held startup does not contact GitLab.' : 'No open assigned ready-for-agent issues on this page.'}</Empty>
        : <div className="grid gap-5" aria-label="Ready issues">{data.items.map((issue) => <section className="card" key={`${issue.project_id}:${issue.issue_iid}`} aria-labelledby={`issue-${issue.issue_iid}-heading`}>
          <div className="card-heading"><h2 id={`issue-${issue.issue_iid}-heading`}>Issue #{issue.issue_iid} · <span>{issue.title}</span></h2><Badge value={issue.readiness} /></div>
          <div className="p-5"><dl className="facts lg:grid-cols-3">
            <div><dt>Assigned owner</dt><dd>#{issue.assigned_owner_id ?? 'unknown'}</dd></div>
            <div><dt>Readiness</dt><dd><Badge value={issue.readiness} /></dd></div>
            <div><dt>Issue updated</dt><dd><Timestamp value={issue.updated_at} /></dd></div>
            <div><dt>Autofix work</dt><dd>{issue.job ? <><Link to={`/jobs/${issue.job.id}`}>Job #{issue.job.id}</Link> · <Badge value={issue.job.lifecycle} /><div className="small muted">Phase: <Badge value={issue.job.progress.phase} /> · outcome: <Badge value={issue.job.outcome} /></div></> : 'No recorded job'}</dd></div>
          </dl><p className="mt-4"><WebLink url={issue.web_url}>Open issue #{issue.issue_iid} in GitLab</WebLink></p><IssueControls issue={issue} stale={stale} jobStale={query.stale || !!query.error} /></div>
        </section>)}</div>}
      <div className="toolbar mt-5"><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous issue page</button><span>Page {page}</span>
        <button type="button" disabled={data.next_page === null} onClick={() => { if (data.next_page !== null) onPage(data.next_page) }}>Next issue page</button></div>
    </>}
  </>
}

export default function Issues() {
  const [params, setParams] = useSearchParams()
  const sole = useSoleProject()
  const paramId = parseId(params.get('project_id'))
  const projectId = sole ? sole.id : paramId
  const page = Number(params.get('page') ?? 1)
  const invalid = [...params.keys()].some((key) => !['project_id', 'page'].includes(key) || params.getAll(key).length !== 1)
    || (!sole && params.has('project_id') && paramId === null) || !Number.isSafeInteger(page) || page < 1 || page > 100
  return <>
    <div className="page-heading"><div><p className="eyebrow">MANUAL ISSUE FIXING</p><h1>Ready issues</h1><p className="muted">Open issues assigned to the configured Automation Owner and labelled ready-for-agent. Queue fix admits one operator-confirmed job; job progress, publication and CI status are separate observations.</p></div></div>
    {sole ? <BanterProject /> : <SelectProject key={params.get('project_id') ?? ''} value={params.get('project_id') ?? ''} onSelect={(value) => setParams({ project_id: value })} />}
    {invalid ? <p className="notice danger">Choose a configured project and issue page from 1 to 100.</p> : projectId === null ? <Empty>Select a project to view its ready issues.</Empty>
      : <Inventory key={`${projectId}:${page}`} projectId={projectId} page={page} onPage={(next) => setParams({ project_id: String(projectId), page: String(next) })} />}
  </>
}
