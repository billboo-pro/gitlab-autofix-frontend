import { useState } from 'react'
import { parseId } from '../api/identifiers'
import { useAuth } from '../auth/useAuth'
import { useProjects } from '../data/useProjects'
import { useSoleProject } from '../data/useSoleProject'
import { useFixingModelSelection } from '../data/useModels'
import ModelSelect from '../ui/ModelSelect'
import ProjectSelect from '../ui/ProjectSelect'
import TargetBranchSelect, { type TargetBranch } from '../ui/TargetBranchSelect'
import { useControls } from './useControls'
import { useAutomation } from './useAutomation'

type ResourceType = 'issue' | 'merge_request'

export default function ManualStart({ stale, dryRun }: { stale: boolean; dryRun: boolean | null }) {
  const auth = useAuth()
  const projects = useProjects()
  const sole = useSoleProject()
  const { controller } = useControls()
  const automation = useAutomation()
  const model = useFixingModelSelection()
  const [project, setProject] = useState('')
  const [type, setType] = useState<ResourceType>('merge_request')
  const [iid, setIid] = useState('')
  const [targetBranch, setTargetBranch] = useState<TargetBranch>('main')
  const [error, setError] = useState<string | null>(null)
  const disabled = !automation.changesAllowed || stale || auth.stale || auth.pending || (sole === null && (projects.stale || !projects.data)) || controller.blocked
  return <section className="card model-controls-card mb-6" aria-labelledby="manual-start-heading"><div className="card-heading"><h2 id="manual-start-heading">Manual start</h2><span className="small muted">Issues and MRs · backend-owned eligibility, scope and normal policy</span></div><div className="p-5">
    <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault()
      if (disabled || !model.ready) return
      const projectId = sole ? sole.id : parseId(project)
      const resourceId = parseId(iid)
      if (projectId === null || resourceId === null || (sole === null && !projects.data?.items.some((item) => item.id === projectId))) {
        setError('Choose a configured project and enter a positive safe integer resource number.'); return
      }
      setError(null)
      controller.begin({ kind: 'start', resource: { project_id: projectId, resource_type: type, resource_iid: resourceId, model: model.model, ...(type === 'issue' ? { target_branch: targetBranch } : {}) } },
        'Confirm manual start', `Queue normal work for this requested ${type === 'issue' ? 'issue' : 'merge request'}, not a caller-chosen execution target.${type === 'issue' ? ` Target branch: ${targetBranch}.` : ''} Fixing model: ${model.model}. Current service mode: ${dryRun === null ? 'unknown' : dryRun ? 'dry run' : 'live'}. Eligibility, latest MR pipeline, scope, budgets and final execution admission remain backend-owned.`, 'Queue work')
    }}>
      {sole ? <p className="m-0 self-center">Project <code>{sole.path}</code> · #{sole.id}</p> : <ProjectSelect value={project} onChange={setProject} disabled={disabled} />}
      <label>Resource type<select name="resource_type" value={type} disabled={disabled} onChange={(event) => setType(event.target.value as ResourceType)}><option value="issue">Issue</option><option value="merge_request">Merge request</option></select></label>
      <label>Resource number (IID)<input name="resource_iid" type="number" min={1} max={Number.MAX_SAFE_INTEGER} step={1} value={iid} required disabled={disabled} onChange={(event) => setIid(event.target.value)} /></label>
      <ModelSelect context="manual start" items={model.catalog.data?.items ?? []} value={model.model} onChange={model.setModel} disabled={disabled || !model.selectable} />
      {type === 'issue' && <TargetBranchSelect context="manual start" value={targetBranch} onChange={setTargetBranch} disabled={disabled} />}
      <button className="primary" type="submit" disabled={disabled || !model.ready}>Review start</button>
    </form>
    {error && <p className="notice danger mt-4" role="alert">{error}</p>}
    <p className="small muted mt-4 mb-0">Use the number within the project, not a global GitLab object ID. No prompt, URL, pipeline, branch, revision, profile or force overrides. After a reload, check Actions before issuing a new request; retry material stays in memory only.</p>
  </div></section>
}
