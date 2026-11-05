import { useState } from 'react'
import type { Schema } from '../api/types'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { useProjects } from '../data/useProjects'
import ProjectSelect from '../ui/ProjectSelect'
import { useControls } from './useControls'
import { useAutomation } from './useAutomation'

export default function ManualStart({ stale, dryRun }: { stale: boolean; dryRun: boolean | null }) {
  const auth = useAuth()
  const projects = useProjects()
  const { controller } = useControls()
  const automation = useAutomation()
  const [project, setProject] = useState('')
  const [type, setType] = useState<Schema<'StartInput'>['resource_type']>('issue')
  const [iid, setIid] = useState('')
  const [error, setError] = useState<string | null>(null)
  const disabled = !automation.changesAllowed || stale || auth.stale || auth.pending || projects.stale || !projects.data || controller.blocked
  return <section className="card mb-6" aria-labelledby="manual-start-heading"><div className="card-heading"><h2 id="manual-start-heading">Manual start</h2><span className="small muted">Existing GitLab resource · normal backend policy</span></div><div className="p-5">
    <form className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto]" onSubmit={(event) => {
      event.preventDefault()
      if (disabled) return
      const projectId = parseId(project)
      const resourceId = parseId(iid)
      if (projectId === null || resourceId === null || !projects.data?.items.some((item) => item.id === projectId)) {
        setError('Choose a configured project and enter a positive safe integer issue/MR number.'); return
      }
      setError(null)
      controller.begin({ kind: 'start', resource: { project_id: projectId, resource_type: type, resource_iid: resourceId } },
        'Confirm manual start', `Queue normal work for this requested resource, not a caller-chosen execution target. Current service mode: ${dryRun === null ? 'unknown' : dryRun ? 'dry run' : 'live'}. Eligibility, latest MR pipeline, scope, budgets and final execution admission remain backend-owned.`, 'Queue work')
    }}>
      <ProjectSelect value={project} onChange={setProject} disabled={disabled} />
      <label>Resource type<select value={type} disabled={disabled} onChange={(event) => setType(event.target.value as typeof type)}><option value="issue">Issue</option><option value="merge_request">Merge request</option></select></label>
      <label>Resource number (IID)<input name="resource_iid" type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} value={iid} required disabled={disabled} onChange={(event) => setIid(event.target.value)} /></label>
      <button className="primary" type="submit" disabled={disabled}>Review start</button>
    </form>
    {error && <p className="notice danger mt-4" role="alert">{error}</p>}
    <p className="small muted mt-4 mb-0">Use the number within the project, not a global GitLab object ID. No prompt, URL, pipeline, branch, revision, profile or force overrides. After a reload, check Actions before issuing a new request; retry material stays in memory only.</p>
  </div></section>
}
