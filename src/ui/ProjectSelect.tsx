import { useProjects } from '../data/useProjects'

export default function ProjectSelect({ value, onChange, disabled = false }: {
  value: string; onChange: (value: string) => void; disabled?: boolean
}) {
  const projects = useProjects()
  return <label>Project<select name="project_id" required value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
    <option value="">Choose configured project</option>
    {value && !projects.data?.items.some((project) => String(project.id) === value) && <option value={value}>Project #{value} (not in current choices)</option>}
    {projects.data?.items.map((project) => <option key={project.id} value={project.id}>{project.path} · #{project.id}</option>)}
  </select></label>
}
