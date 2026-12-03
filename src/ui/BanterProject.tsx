import { useProjects } from '../data/useProjects'
import { useSoleProject } from '../data/useSoleProject'

/**
 * Project context label. A single-project deployment keeps the fixed label;
 * a multi-project deployment shows the selected project alongside its picker.
 */
export default function BanterProject({ projectId }: { projectId?: number | null }) {
  const sole = useSoleProject()
  const projects = useProjects()
  const project = projectId === undefined
    ? sole
    : projects.data?.items.find((item) => item.id === projectId) ?? null
  if (!project || (projectId !== undefined && (projects.stale || projects.error))) return null
  return <p className="notice mb-6">Project: <code>{project.path}</code> · #{project.id}</p>
}
