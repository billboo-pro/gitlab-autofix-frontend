import type { Schema } from '../api/types'
import { useProjects } from './useProjects'

/**
 * The one configured project when the inventory is fresh and unambiguous.
 * Banter-only V1 serves a single project, so views can show a fixed label
 * instead of an unnecessary multi-project picker.
 */
export function useSoleProject(): Schema<'Project'> | null {
  const projects = useProjects()
  if (projects.stale || projects.error || !projects.data) return null
  return projects.data.items.length === 1 ? projects.data.items[0] : null
}
