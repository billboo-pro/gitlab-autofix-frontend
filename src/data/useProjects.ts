import { useContext } from 'react'
import { ProjectsContext } from './projects-context'

export function useProjects() {
  const projects = useContext(ProjectsContext)
  if (!projects) throw new Error('Configured-project context is required.')
  return projects
}
