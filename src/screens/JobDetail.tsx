import { useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Schema } from '../api/types'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { usePolling } from '../data/usePolling'
import AvailabilityNotice from '../evidence/AvailabilityNotice'
import Logs from '../evidence/Logs'
import Artifacts from '../evidence/Artifacts'
import JobControls from '../controls/JobControls'
import { Badge, Empty, QueryStatus, Timestamp, WebLink } from '../ui/common'
import { lifecycleMeaning } from '../ui/job-status'

function NarrativeList({ values }: { values: string[] }) {
  return values.length ? <ul className="list-disc space-y-2 pl-5">{values.map((text, index) => <li className="whitespace-pre-wrap break-words" key={index}>{text}</li>)}</ul>
    : <p className="muted">Not recorded.</p>
}

function formatUsd(usage: Schema<'UsageSummary'>): string {
  if (usage.cost_status !== 'observed' || usage.estimated_cost_usd === null) {
    return 'Cost unavailable (missing pricing/usage)'
  }
  return `$${usage.estimated_cost_usd.toFixed(usage.estimated_cost_usd < 0.01 ? 4 : 2)}`
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return 'Not recorded'
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  const mins = Math.floor(seconds / 60)
  const rem = Math.round(seconds % 60)
  return `${mins}m ${rem}s`
}

function ResourceLabel({ resource }: { resource: Schema<'Resource'> | null }) {
  return resource ? <span>Project #{resource.project_id} · {resource.resource_type === 'issue' ? 'Issue #' : 'MR !'}{resource.resource_iid}</span>
    : <span className="muted">Requested resource not recorded</span>
}

function JobView({ id }: { id: number }) {
  const { client } = useAuth()
  const load = useCallback((signal: AbortSignal) => client.job(id, signal), [client, id])
  const query = usePolling(load)
  const data = query.data
  const job = data?.job
  return <>
    <Link className="small" to="/jobs">← Job history</Link>
    <div className="page-heading mt-4"><div><p className="eyebrow">AUTOMATION JOB</p><h1>Job #{id}</h1>
      {job && <p className="muted">{job.context?.title ?? 'Historical title not recorded'}</p>}</div>
      {data && <span className="small muted">Snapshot: <Timestamp value={data.observed_at} /></span>}</div>
    <QueryStatus query={query} label="job" />
    {data && job && <>
      <p className="notice mb-6">Full issue acceptance is not established by passing checks or verified publication. Lifecycle, execution outcome, agent claims, verification and publication are separate.</p>
      {job.outcome === 'canceled' && <p className="notice warn mb-6">Cancellation is not rollback. Any independently observed publication remains visible even on this canceled job.</p>}
      {(data.publication.external_review_pending || job.external_review_pending) && <p className="notice warn mb-6">Worker delivery verified — external review pending. Passing worker checks do not establish AI or human reviewer acceptance.</p>}
      <section className="card mb-6" aria-labelledby="job-summary-heading">
        <div className="card-heading"><h2 id="job-summary-heading">Execution summary</h2><Badge value={job.execution_mode} /></div>
        <dl className="facts p-5 lg:grid-cols-3">
          <div><dt>Job lifecycle</dt><dd><Badge value={job.lifecycle} /></dd></div>
          <div><dt>Fixing model</dt><dd><code>{job.model_selection?.model ?? 'Not recorded'}</code>
            {job.model_selection?.name && <div className="small muted">{job.model_selection.name}</div>}</dd></div>
          <div><dt>Model selection</dt><dd>{job.model_selection?.source === 'default' ? 'Shared default at queue admission'
            : job.model_selection?.source === 'explicit' ? 'Specified in the queue request'
            : job.model_selection?.source === 'inherited' ? 'Inherited from preserved work'
            : job.model_selection?.source === 'observed' ? 'Observed historical model; selection time not recorded' : 'Not recorded'}
            {job.model_selection?.source_job_id && <div><Link to={`/jobs/${job.model_selection.source_job_id}`}>Source job #{job.model_selection.source_job_id}</Link></div>}</dd></div>
          <div><dt>Model selected at</dt><dd><Timestamp value={job.model_selection?.selected_at} /></dd></div>
          <div><dt>Lifecycle meaning</dt><dd>{lifecycleMeaning({ lifecycle: job.lifecycle, outcome: job.outcome, phase: job.progress.phase, externalReviewPending: data.publication.external_review_pending === true || job.external_review_pending === true }) ?? 'Not determined'}</dd></div>
          <div><dt>Execution outcome</dt><dd>{job.outcome ? <Badge value={job.outcome} tone={job.outcome === 'canceled' || job.outcome === 'needs_human' ? 'warn' : undefined} /> : 'Not terminal'}</dd></div>
          <div><dt>Cancellation request</dt><dd>{job.cancel_requested ? 'Requested — not proof of stopping' : 'Not requested'}</dd></div>
          <div><dt>Queued / created</dt><dd><Timestamp value={job.created_at} /></dd></div>
          <div><dt>Worker claim / preparation start</dt><dd><Timestamp value={job.started_at} /></dd></div>
          <div><dt>Finished</dt><dd><Timestamp value={job.finished_at} /></dd></div>
          <div><dt>Human review required</dt><dd>{job.attention.requires_human_review === null ? 'Unknown' : job.attention.requires_human_review ? 'Yes — acknowledgment does not resolve it' : 'Not required'}</dd></div>
          <div><dt>Attention acknowledgment</dt><dd>{job.attention.acknowledged ? 'Seen — not resolved' : 'Not acknowledged'}<div><Timestamp value={job.attention.acknowledged_at} /></div></dd></div>
        </dl>
        <div className="px-5 pb-5"><p className="small muted">The fixing model is read-only for this job and its continuations. Attribution does not prove an LLM ran; usage is recorded separately. Summarization is managed independently.</p><JobControls job={job} stale={query.stale || !!query.error} /></div>
      </section>
      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <section className="card" aria-labelledby="context-heading"><div className="card-heading"><h2 id="context-heading">Observed GitLab context</h2></div><div className="p-5">
          {job.context ? <dl className="facts">
            <div><dt>Observed project path</dt><dd>{job.context.project_path ?? 'Not recorded'}</dd></div>
            <div><dt>Observed title</dt><dd className="whitespace-pre-wrap">{job.context.title ?? 'Not recorded'}</dd></div>
            <div><dt>Observation time</dt><dd><Timestamp value={job.context.observed_at} /></dd></div>
            <div><dt>Observed resource link</dt><dd><WebLink url={job.context.web_url}>Open in GitLab ↗</WebLink></dd></div>
          </dl> : <Empty>Observed GitLab context was not recorded for this legacy job.</Empty>}
          <p className="small muted mt-4 mb-0">Historical observation, not a guarantee of current GitLab state. No live backfill.</p>
        </div></section>
        <section className="card" aria-labelledby="phase-heading"><div className="card-heading"><h2 id="phase-heading">Observed execution phase</h2><Badge value={job.progress.phase} /></div><div className="p-5">
          <dl className="facts"><div><dt>Phase observed at</dt><dd><Timestamp value={job.progress.phase_observed_at} /></dd></div>
            <div><dt>Process started at</dt><dd><Timestamp value={job.progress.process_started_at} /></dd></div>
            <div><dt>Last process output</dt><dd><Timestamp value={job.progress.last_output_at} /></dd></div></dl>
          <p className="small muted mt-4 mb-0">Only the current/last directly observed phase is supplied, not a phase timeline, completion percentage, thought stream or hung verdict.</p>
        </div></section>
      </div>
      {job.usage && <section className="card mb-6" aria-labelledby="usage-heading">
        <div className="card-heading"><h2 id="usage-heading">Observed LLM usage &amp; spend</h2><Badge value={job.usage.cost_status} tone={job.usage.cost_status === 'observed' ? 'good' : 'warn'} /></div>
        <dl className="facts p-5 lg:grid-cols-3">
          <div><dt>Estimated spend</dt><dd>{formatUsd(job.usage)}</dd></div>
          <div><dt>Steps used</dt><dd>{job.usage.steps_used.toLocaleString()}</dd></div>
          <div><dt>Agent duration</dt><dd>{formatDuration(job.usage.duration_seconds)}</dd></div>
          <div><dt>Model</dt><dd><code>{job.usage.model ?? 'Not recorded'}</code></dd></div>
          <div><dt>Peak step input context</dt><dd>{job.usage.peak_step_input_tokens.toLocaleString()} tokens</dd></div>
          <div><dt>Tokens (in / out / reasoning)</dt><dd>{job.usage.tokens_input.toLocaleString()} / {job.usage.tokens_output.toLocaleString()} / {job.usage.tokens_reasoning.toLocaleString()}</dd></div>
          <div><dt>Prompt cache (read / write)</dt><dd>{job.usage.tokens_cache_read.toLocaleString()} / {job.usage.tokens_cache_write.toLocaleString()}</dd></div>
        </dl>
      </section>}
      <section className="card mb-6" aria-labelledby="target-heading"><div className="card-heading"><h2 id="target-heading">Requested resource &amp; execution target</h2></div><div className="p-5">
        <dl className="facts lg:grid-cols-3">
          <div><dt>Originally requested / triggered resource</dt><dd><ResourceLabel resource={job.resource} /></dd></div>
          <div><dt>Trigger origin / kind</dt><dd>{job.trigger.origin} / {job.trigger.kind}</dd></div>
          <div><dt>Trigger pipeline / status</dt><dd>{job.trigger.pipeline_id ?? 'Not recorded'} / {job.trigger.pipeline_status ?? 'Not recorded'}</dd></div>
          <div><dt>Trigger pipeline revision</dt><dd><code>{job.trigger.pipeline_sha ?? 'Not recorded'}</code></dd></div>
          <div><dt>Trigger branch</dt><dd><code>{job.trigger.branch ?? 'Not recorded'}</code></dd></div>
          {job.trigger.target_branch && <div><dt>Requested target branch</dt><dd><code>{job.trigger.target_branch}</code></dd></div>}
          <div><dt>Originating operator action</dt><dd>{job.trigger.action_id ? <Link to={`/actions/${encodeURIComponent(job.trigger.action_id)}`}>Inspect action</Link> : 'Not recorded'}</dd></div>
          <div><dt>Webhook receipt reference</dt><dd>{job.trigger.receipt_id ? <><code>{job.trigger.receipt_id}</code> <Link to="/receipts">Receipt history</Link></> : 'Not recorded'}</dd></div>
          {data.execution_target && <>
            <div><dt>Resolved MR at execution</dt><dd>{data.execution_target.merge_request_iid === null ? 'No MR observed at resolution' : <Link to={`/budgets?project_id=${data.execution_target.project_id}&mr_iid=${data.execution_target.merge_request_iid}`}>MR !{data.execution_target.merge_request_iid} · attempt budget</Link>}</dd></div>
            <div><dt>Authorized source revision</dt><dd><code>{data.execution_target.source_revision ?? 'Not recorded'}</code></dd></div>
            <div><dt>Source → target branch</dt><dd><code>{data.execution_target.source_branch ?? 'Not recorded'} → {data.execution_target.target_branch ?? 'Not recorded'}</code></dd></div>
            <div><dt>Observed work kind</dt><dd><Badge value={data.execution_target.work_kind} /></dd></div>
            <div><dt>Target observed at</dt><dd><Timestamp value={data.execution_target.observed_at} /></dd></div>
          </>}
        </dl>
        {!data.execution_target && <p className="notice mt-4 mb-0">Execution target pending or not recorded. A later published MR does not retroactively rewrite the resolution snapshot.</p>}
      </div></section>
      <section className="card mb-6" aria-labelledby="report-heading"><div className="card-heading"><h2 id="report-heading">Execution report</h2><span className="small muted">Bounded projected narrative</span></div><div className="p-5">
        <AvailabilityNotice value={data.report.availability} />
        {data.report.availability === 'available' && <div className="space-y-5">
          <div><h3>Diagnosis</h3><p className="whitespace-pre-wrap break-words">{data.report.diagnosis ?? 'Not recorded'}</p></div>
          <div><h3>Discussion summary</h3><p className="whitespace-pre-wrap break-words">{data.report.discussion_summary ?? 'Not recorded'}</p></div>
          <div><h3>Attempted solutions</h3><NarrativeList values={data.report.attempted_solutions} /></div>
          <div><h3>Changes</h3><NarrativeList values={data.report.changes} /></div>
          <div><h3>Limitations</h3><NarrativeList values={data.report.limitations} /></div>
        </div>}
        <div className="mt-5 rounded-lg border border-line bg-subtle p-4"><h3>Unverified agent claim</h3>
          {data.report.agent_claim ? <><Badge value={data.report.agent_claim.outcome} /><p className="mt-2 mb-0 whitespace-pre-wrap break-words">{data.report.agent_claim.verification_summary ?? 'Verification assertion not recorded'}</p></>
            : <p className="muted mb-0">Agent assertion not recorded. Do not infer verification or publication.</p>}
        </div>
        <p className="small muted mt-4 mb-0">This is not the complete original conversation; narratives may already be truncated.</p>
      </div></section>
      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <section className="card" aria-labelledby="verification-heading"><div className="card-heading"><h2 id="verification-heading">Worker verification</h2><Badge value={data.verification.status} tone={data.verification.status === 'passed' ? 'good' : 'warn'} /></div><div className="p-5">
          <AvailabilityNotice value={data.verification.availability} />
          <p className="small"><strong>Candidate revision:</strong> <code>{data.verification.candidate_revision ?? 'Not recorded'}</code></p>
          <p className="small muted">Showing {data.verification.checks.length} of {data.verification.total_checks} recorded checks.{data.verification.checks_truncated && ' Check list truncated; more results were not returned.'}</p>
          {data.verification.checks.some((check) => check.required && check.status !== 'passed') && <p className="notice warn">Required-check evidence gaps remain. Skipped or unavailable required checks are not passes.</p>}
          {data.verification.checks.map((check, index) => <div className="mb-3 rounded-md border border-line p-3" key={index}>
            <div className="flex flex-wrap justify-between gap-2"><strong>{check.name}</strong><Badge value={check.status} tone={check.status === 'passed' ? 'good' : 'warn'} /></div>
            <div className="small muted">{check.required ? 'Required' : 'Optional'} · {check.kind} · exit code {check.exit_code ?? 'not recorded'}</div>
            <div className="small">Revision: <code>{check.revision ?? 'Not recorded'}</code></div>
            {check.artifact_ids.map((artifact) => <div className="small" key={artifact}><a href="#artifacts-heading">Artifact reference: {artifact}</a></div>)}
          </div>)}
          {data.verification.limitations.length > 0 && <NarrativeList values={data.verification.limitations} />}
          <p className="small muted mt-4 mb-0">Independent worker evidence, not agent assertions or complete issue acceptance. File expiry does not change recorded check correctness.</p>
        </div></section>
        <section className="card" aria-labelledby="publication-heading"><div className="card-heading"><h2 id="publication-heading">Publication evidence</h2><Badge value={data.publication.status} tone={data.publication.status === 'verified' ? 'good' : undefined} /></div><div className="p-5">
          <AvailabilityNotice value={data.publication.availability} />
          <dl className="facts">
            <div><dt>Publication path</dt><dd><Badge value={data.publication.method ?? 'unknown'} /></dd></div>
            <div><dt>Push independently verified</dt><dd>{data.publication.push_verified === null ? 'Not recorded' : data.publication.push_verified ? 'Verified' : 'Not verified'}</dd></div>
            <div><dt>Required MR independently verified</dt><dd>{data.publication.merge_request_verified === null ? 'Not recorded' : data.publication.merge_request_verified ? 'Verified' : 'Not verified'}</dd></div>
            <div><dt>Delivered commit</dt><dd><code>{data.publication.commit_sha ?? 'Not recorded'}</code></dd></div>
            <div><dt>Observed publication branch</dt><dd><code>{data.publication.branch ?? 'Not recorded'}</code></dd></div>
            <div><dt>Published MR association</dt><dd><ResourceLabel resource={data.publication.merge_request} /></dd></div>
            <div><dt>Delivery observed at</dt><dd><Timestamp value={data.publication.observed_at} /></dd></div>
            <div><dt>External review</dt><dd>{data.publication.external_review_pending ? 'Pending — re-run reviewer on delivered head' : 'Not gated on review remediation'}</dd></div>
            <div><dt>Published resource link</dt><dd><WebLink url={data.publication.web_url}>Open published MR ↗</WebLink></dd></div>
          </dl><p className="small muted mt-4 mb-0">Delivery evidence is retained on cancellation. Verified publication is not CI success or full issue acceptance.</p>
        </div></section>
      </div>
      <Logs jobId={id} />
      <Artifacts jobId={id} />
      {(data.related_job_ids.length > 0 || data.related_jobs_truncated) && <section className="card p-5 mb-6"><h2>Related jobs</h2><p>{data.related_job_ids.map((jobId) => <Link className="inline-link" key={jobId} to={`/jobs/${jobId}`}>Job #{jobId}</Link>)}</p>
        {data.related_jobs_truncated && <p className="notice warn">Related-job references are truncated.</p>}</section>}
    </>}
  </>
}

export default function JobDetail() {
  const { jobId } = useParams()
  const id = parseId(jobId)
  return id === null ? <><h1>Invalid job identifier</h1><p className="notice danger">Use a positive JavaScript-safe integer job ID. No request was sent.</p><Link to="/jobs">Job history</Link></>
    : <JobView key={id} id={id} />
}
