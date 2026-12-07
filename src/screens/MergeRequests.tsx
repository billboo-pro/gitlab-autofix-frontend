import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Schema } from '../api/types'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import { useSoleProject } from '../data/useSoleProject'
import { useFixingModelSelection, useModels } from '../data/useModels'
import ModelSelect from '../ui/ModelSelect'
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
  }}><ProjectSelect value={project} onChange={setProject} /><button className="primary" type="submit">Show owned MRs</button></form>
}

function MRControls({ mr, stale, jobStale }: { mr: Schema<'OwnedMergeRequest'>; stale: boolean; jobStale: boolean }) {
  const auth = useAuth()
  const automation = useAutomation()
  const { controller } = useControls()
  const model = useFixingModelSelection()
  const disabled = stale || !mr.can_run || !automation.changesAllowed || auth.stale || auth.pending || controller.blocked
  return <>
    <div className="fixing-controls">
      <ModelSelect context={`MR !${mr.mr_iid}`} items={model.catalog.data?.items ?? []} value={model.model}
        onChange={model.setModel} disabled={disabled || !model.selectable} />
      <button type="button" disabled={disabled || !model.ready} aria-label={`Queue fix: MR !${mr.mr_iid}`}
        onClick={() => controller.begin({ kind: 'start', resource: { project_id: mr.project_id, resource_type: 'merge_request', resource_iid: mr.mr_iid, model: model.model } },
          'Confirm Queue fix', `Request a fresh job for MR !${mr.mr_iid}. Fixing model: ${model.model}. The backend rechecks ownership and the current failed pipeline, scope and remaining attempt budget before admitting work. This does not resume an old agent, reset attempts or release Automation Hold.`, 'Queue fix')}>Queue fix</button>
    </div>
    {mr.run_block_reason && <p className="small muted mt-3 mb-0">{mr.run_block_reason}</p>}
    {mr.job && <p className="small muted mt-3 mb-0" title={mr.job.model_selection?.model ?? undefined}>Recorded job model: <code>{mr.job.model_selection?.name ?? mr.job.model_selection?.model ?? 'Not recorded'}</code></p>}
    {mr.job && <JobControls job={mr.job} stale={jobStale} />}
  </>
}

function Inventory({ projectId, page, onPage }: { projectId: number; page: number; onPage: (page: number) => void }) {
  const { client } = useAuth()
  const models = useModels()
  const load = useCallback((signal: AbortSignal) => client.ownedMergeRequests(projectId, page, signal), [client, projectId, page])
  const query = usePolling(load)
  const data = query.data
  const stale = query.stale || !!query.error || !data || data.stale
  return <>
    <QueryStatus query={query} label="owned merge requests" />
    <QueryStatus query={models.catalog} label="fixing models" />
    <QueryStatus query={models.settings} label="shared model settings" />
    {data && <>
      <p className={`notice mb-6 ${data.stale ? 'warn' : ''}`} role="status">{data.reason ?? 'Shared MR metadata snapshot; controls independently recheck current authority.'}
        <span className="block small mt-2">GitLab checked: <Timestamp value={data.gitlab_observed_at} /> · <Badge value={data.availability} /></span></p>
      {data.items.length === 0 ? <Empty>{data.availability === 'unavailable' ? 'No owned-MR snapshot is available. Held startup does not contact GitLab.' : 'No open owned MRs on this page.'}</Empty>
        : <div className="grid gap-5" aria-label="Owned merge requests">{data.items.map((mr) => <section className="card model-controls-card" key={`${mr.project_id}:${mr.mr_iid}`} aria-labelledby={`mr-${mr.mr_iid}-heading`}>
          <div className="card-heading"><h2 id={`mr-${mr.mr_iid}-heading`}>MR !{mr.mr_iid} · <span>{mr.title}</span></h2><Badge value={mr.pipeline_status} /></div>
          <div className="p-5"><dl className="facts lg:grid-cols-3">
            <div><dt>Source → target</dt><dd><code>{mr.source_branch ?? 'Unknown'}</code> → <code>{mr.target_branch ?? 'Unknown'}</code></dd></div>
            <div><dt>Observed CI</dt><dd><Badge value={mr.pipeline_status} /> · pipeline #{mr.pipeline_id ?? 'unknown'}{mr.failure_classification && <> · failure class <Badge value={mr.failure_classification} tone={mr.failure_classification === 'code_failure' ? undefined : 'warn'} /></>}{mr.pipeline_current === false && ' · source coverage unverified'}</dd></div>
            <div><dt>MR updated</dt><dd><Timestamp value={mr.updated_at} /></dd></div>
            <div><dt>Autofix work</dt><dd>{mr.job ? <><Link to={`/jobs/${mr.job.id}`}>Job #{mr.job.id}</Link> · <Badge value={mr.job.lifecycle} /><div className="small muted">Phase: <Badge value={mr.job.progress.phase} /> · outcome: <Badge value={mr.job.outcome} /></div></> : 'No recorded job'}</dd></div>
          </dl><p className="mt-4"><WebLink url={mr.web_url}>Open MR !{mr.mr_iid} in GitLab</WebLink></p><MRControls mr={mr} stale={stale} jobStale={query.stale || !!query.error} /></div>
        </section>)}</div>}
      <div className="toolbar mt-5"><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous MR page</button><span>Page {page}</span>
        <button type="button" disabled={data.next_page === null} onClick={() => { if (data.next_page !== null) onPage(data.next_page) }}>Next MR page</button></div>
    </>}
  </>
}

export default function MergeRequests() {
  const [params, setParams] = useSearchParams()
  const sole = useSoleProject()
  const paramId = parseId(params.get('project_id'))
  const projectId = sole ? sole.id : paramId
  const page = Number(params.get('page') ?? 1)
  const invalid = [...params.keys()].some((key) => !['project_id', 'page'].includes(key) || params.getAll(key).length !== 1)
    || (!sole && params.has('project_id') && paramId === null) || !Number.isSafeInteger(page) || page < 1 || page > 100
  return <>
    <div className="page-heading"><div><p className="eyebrow">FAILED-MR PIPELINE REPAIR</p><h1>Owned merge requests</h1><p className="muted">Open MRs authored by the configured Automation Owner. Job progress, publication and CI status are separate observations.</p></div></div>
    {sole ? <BanterProject /> : <><SelectProject key={params.get('project_id') ?? ''} value={params.get('project_id') ?? ''} onSelect={(value) => setParams({ project_id: value })} />{projectId !== null && <BanterProject projectId={projectId} />}</>}
    {invalid ? <p className="notice danger">Choose a configured project and MR page from 1 to 100.</p> : projectId === null ? <Empty>Select a project to view its owned MRs.</Empty>
      : <Inventory key={`${projectId}:${page}`} projectId={projectId} page={page} onPage={(next) => setParams({ project_id: String(projectId), page: String(next) })} />}
  </>
}
