import { useSoleProject } from '../data/useSoleProject'

/** Fixed Banter-project label for a single-project deployment; renders nothing when ambiguous. */
export default function BanterProject() {
  const project = useSoleProject()
  if (!project) return null
  return <p className="notice mb-6">Banter project: <code>{project.path}</code> · #{project.id}</p>
}
