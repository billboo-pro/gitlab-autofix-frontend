import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Schema } from '../api/types'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { useSoleProject } from '../data/useSoleProject'
import { useFixingModelSelection, useModels } from '../data/useModels'
import ModelSelect from '../ui/ModelSelect'
import TargetBranchSelect, { type TargetBranch } from '../ui/TargetBranchSelect'
import { useControls } from '../controls/useControls'
import { useAutomation } from '../controls/useAutomation'
import JobControls from '../controls/JobControls'
import BanterProject from '../ui/BanterProject'
import ProjectSelect from '../ui/ProjectSelect'
import { Badge, Empty, QueryStatus, Timestamp, WebLink } from '../ui/common'

type BlockerStatusFilter = '' | 'none' | 'unblocked' | 'blocked'

function SelectProject({ value, onSelect }: { value: string; onSelect: (value: string) => void }) {
  const [project, setProject] = useState(value)
  return <form className="card p-5 mb-6" onSubmit={(event) => {
    event.preventDefault()
    if (parseId(project) !== null) onSelect(project)
  }}><ProjectSelect value={project} onChange={setProject} /><button className="primary" type="submit">Show ready issues</button></form>
}

function blockerStateBadge(state: Schema<'IssueBlocker'>['state']) {
  if (state === 'closed') return <Badge value="Closed" tone="good" />
  if (state === 'opened') return <Badge value="Open" tone="warn" />
  return <Badge value="Unknown" />
}

function BlockerInfo({ status, blockedBy }: { status: Schema<'ReadyIssue'>['blocker_status']; blockedBy: Schema<'IssueBlocker'>[] }) {
  if (status === 'none' || blockedBy.length === 0) return <Badge value="None" />
  return <>
    {status === 'unblocked' ? <Badge value="Unblocked" tone="good" /> : <Badge value="Blocked" tone="warn" />}
    <ul className="mt-2 mb-0 list-none p-0 small">{blockedBy.map((blocker) => {
      const label = blocker.reference.startsWith('#') ? `Issue ${blocker.reference}` : blocker.reference
      return <li className="mt-1" key={`${blocker.project_id ?? blocker.reference}:${blocker.issue_iid}`}>
        {blockerStateBadge(blocker.state)}{' '}
        {blocker.web_url ? <WebLink url={blocker.web_url}>{label}</WebLink> : <code>{label}</code>}
        {blocker.title ? ` · ${blocker.title}` : ''}
      </li>
    })}</ul>
  </>
}

function IssueControls({ issue, stale, jobStale }: { issue: Schema<'ReadyIssue'>; stale: boolean; jobStale: boolean }) {
  const auth = useAuth()
  const automation = useAutomation()
  const { controller } = useControls()
  const model = useFixingModelSelection()
  const [targetBranch, setTargetBranch] = useState<TargetBranch>('main')
  const isBlocked = issue.blocker_status === 'blocked'
  const disabled = stale || isBlocked || !issue.can_run || !automation.changesAllowed || auth.stale || auth.pending || controller.blocked
  const blockReason = issue.run_block_reason ?? (isBlocked ? 'Issue is blocked by open prerequisites.' : null)
  return <>
    <div className="fixing-controls">
      <ModelSelect context={`issue #${issue.issue_iid}`} items={model.catalog.data?.items ?? []} value={model.model}
        onChange={model.setModel} disabled={disabled || !model.selectable} />
      <TargetBranchSelect context={`issue #${issue.issue_iid}`} value={targetBranch} onChange={setTargetBranch} disabled={disabled} />
      <button type="button" disabled={disabled || !model.ready} aria-label={`Queue fix: issue #${issue.issue_iid}`}
        onClick={() => controller.begin({ kind: 'start', resource: { project_id: issue.project_id, resource_type: 'issue', resource_iid: issue.issue_iid, model: model.model, target_branch: targetBranch } },
          'Confirm Queue fix', `Request a fresh job for issue #${issue.issue_iid}. Target branch: ${targetBranch}. Fixing model: ${model.model}. The backend rechecks assignment, readiness, scope and the current target before admitting work. This does not resume an old agent or release Automation Hold.`, 'Queue fix')}>Queue fix</button>
    </div>
    {blockReason && <p className="small muted mt-3 mb-0">{blockReason}</p>}
    {issue.job && <p className="small muted mt-3 mb-0" title={issue.job.model_selection?.model ?? undefined}>Recorded job model: <code>{issue.job.model_selection?.name ?? issue.job.model_selection?.model ?? 'Not recorded'}</code></p>}
    {issue.job && <JobControls job={issue.job} stale={jobStale} />}
  </>
}

function Inventory({ projectId, page, blockerStatus, onBlockerStatus, onPage }: {
  projectId: number; page: number; blockerStatus: BlockerStatusFilter
  onBlockerStatus: (status: BlockerStatusFilter) => void; onPage: (page: number) => void
}) {
  const { client } = useAuth()
  const models = useModels()
  const load = useCallback((signal: AbortSignal) => client.readyIssues(projectId, page, signal), [client, projectId, page])
  const query = usePolling(load)
  const data = query.data
  const stale = query.stale || !!query.error || !data || data.stale
  const filteredItems = data ? data.items.filter((issue) => !blockerStatus || issue.blocker_status === blockerStatus) : []
  return <>
    <section className="card p-5 mb-6" aria-label="Issue filters">
      <div className="max-w-xs">
        <label>Blocker status
          <select name="blocker_status" value={blockerStatus} onChange={(event) => onBlockerStatus(event.target.value as BlockerStatusFilter)}>
            <option value="">All</option>
            <option value="none">None</option>
            <option value="unblocked">Unblocked</option>
            <option value="blocked">Blocked</option>
          </select>
        </label>
      </div>
    </section>
    <QueryStatus query={query} label="ready issues" />
    <QueryStatus query={models.catalog} label="fixing models" />
    <QueryStatus query={models.settings} label="shared model settings" />
    {data && <>
      <p className={`notice mb-6 ${data.stale ? 'warn' : ''}`} role="status">{data.reason ?? 'Shared ready-issue metadata snapshot; controls independently recheck assignment, readiness and scope.'}
        <span className="block small mt-2">GitLab checked: <Timestamp value={data.gitlab_observed_at} /> · <Badge value={data.availability} /></span></p>
      {data.items.length === 0 ? <Empty>{data.availability === 'unavailable' ? 'No ready-issue snapshot is available. Held startup does not contact GitLab.' : 'No open assigned ready-for-agent issues on this page.'}</Empty>
        : filteredItems.length === 0 ? <Empty>No ready issues on this page match blocker status: {blockerStatus === 'blocked' ? 'Blocked' : blockerStatus === 'unblocked' ? 'Unblocked' : 'None'}.</Empty>
        : <div className="grid gap-5" aria-label="Ready issues">{filteredItems.map((issue) => <section className="card model-controls-card" key={`${issue.project_id}:${issue.issue_iid}`} aria-labelledby={`issue-${issue.issue_iid}-heading`}>
          <div className="card-heading"><h2 id={`issue-${issue.issue_iid}-heading`}>Issue #{issue.issue_iid} · <span>{issue.title}</span></h2><Badge value={issue.readiness} /></div>
          <div className="p-5"><dl className="facts lg:grid-cols-3">
            <div><dt>Assigned owner</dt><dd>#{issue.assigned_owner_id ?? 'unknown'}</dd></div>
            <div><dt>Readiness</dt><dd><Badge value={issue.readiness} /></dd></div>
            <div><dt>Blocked by</dt><dd><BlockerInfo status={issue.blocker_status} blockedBy={issue.blocked_by} /></dd></div>
            <div><dt>Issue created</dt><dd><Timestamp value={issue.created_at} /></dd></div>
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
  const rawBlockerStatus = params.get('blocker_status') ?? ''
  const validBlockerStatus = rawBlockerStatus === '' || rawBlockerStatus === 'none' || rawBlockerStatus === 'unblocked' || rawBlockerStatus === 'blocked'
  const blockerStatus: BlockerStatusFilter = validBlockerStatus ? rawBlockerStatus : ''
  const invalid = [...params.keys()].some((key) => !['project_id', 'page', 'blocker_status'].includes(key) || params.getAll(key).length !== 1)
    || (!sole && params.has('project_id') && paramId === null) || !Number.isSafeInteger(page) || page < 1 || page > 100
    || !validBlockerStatus
  function updateParams(patch: { project_id?: string; page?: string; blocker_status?: BlockerStatusFilter }) {
    const next = new URLSearchParams()
    const nextProject = patch.project_id ?? (sole && !params.has('project_id') ? '' : String(projectId ?? ''))
    const nextPage = patch.page ?? params.get('page') ?? ''
    const nextBlocker = patch.blocker_status !== undefined ? patch.blocker_status : blockerStatus
    if (nextProject) next.set('project_id', nextProject)
    if (nextPage) next.set('page', nextPage)
    if (nextBlocker) next.set('blocker_status', nextBlocker)
    setParams(next)
  }
  return <>
    <div className="page-heading"><div><p className="eyebrow">MANUAL ISSUE FIXING</p><h1>Ready issues</h1><p className="muted">Open issues assigned to the configured Automation Owner and labelled ready-for-agent. Queue fix admits one operator-confirmed job; job progress, publication and CI status are separate observations.</p></div></div>
    {sole ? <BanterProject /> : <><SelectProject key={params.get('project_id') ?? ''} value={params.get('project_id') ?? ''} onSelect={(value) => updateParams({ project_id: value, page: '' })} />{projectId !== null && <BanterProject projectId={projectId} />}</>}
    {invalid ? <p className="notice danger">Choose a configured project, issue page from 1 to 100 and supported blocker status.</p> : projectId === null ? <Empty>Select a project to view its ready issues.</Empty>
      : <Inventory key={`${projectId}:${page}`} projectId={projectId} page={page} blockerStatus={blockerStatus}
          onBlockerStatus={(status) => updateParams({ blocker_status: status })}
          onPage={(next) => updateParams({ project_id: String(projectId), page: String(next) })} />}
  </>
}
