export interface FilterField {
  name: string
  label: string
  kind: 'project' | 'id' | 'enum' | 'date' | 'limit'
  options?: readonly string[]
}

export const jobFields: FilterField[] = [
  { name: 'project_id', label: 'Project', kind: 'project' },
  { name: 'resource_type', label: 'Resource type', kind: 'enum', options: ['issue', 'merge_request'] },
  { name: 'resource_iid', label: 'Issue / MR number', kind: 'id' },
  { name: 'lifecycle', label: 'Lifecycle', kind: 'enum', options: ['queued', 'running', 'finished', 'unknown'] },
  { name: 'outcome', label: 'Execution outcome', kind: 'enum', options: ['published', 'reported', 'needs_human', 'not_a_code_issue', 'skipped', 'canceled', 'dry_run', 'unknown'] },
  { name: 'attention', label: 'Attention', kind: 'enum', options: ['any', 'unacknowledged', 'acknowledged', 'not_required'] },
  { name: 'created_from', label: 'Created from (UTC, inclusive)', kind: 'date' },
  { name: 'created_before', label: 'Created before (UTC, exclusive)', kind: 'date' },
  { name: 'limit', label: 'Page size', kind: 'limit' },
]

export const receiptFields: FilterField[] = [
  { name: 'project_id', label: 'Project', kind: 'project' },
  { name: 'decision', label: 'Intake decision', kind: 'enum', options: ['pending', 'accepted', 'duplicate', 'ignored', 'invalid', 'interrupted', 'unknown'] },
  { name: 'received_from', label: 'Received from (UTC, inclusive)', kind: 'date' },
  { name: 'received_before', label: 'Received before (UTC, exclusive)', kind: 'date' },
  { name: 'limit', label: 'Page size', kind: 'limit' },
]

export const actionFields: FilterField[] = [
  { name: 'project_id', label: 'Project', kind: 'project' },
  { name: 'kind', label: 'Action kind', kind: 'enum', options: ['start', 'cancel', 'replay_candidate', 'reset_budget', 'acknowledge', 'hold', 'pipeline_switch', 'set_default_model', 'unknown'] },
  { name: 'state', label: 'Action state', kind: 'enum', options: ['pending', 'applied', 'no_op', 'rejected', 'interrupted', 'unknown'] },
  { name: 'requested_from', label: 'Requested from (UTC, inclusive)', kind: 'date' },
  { name: 'requested_before', label: 'Requested before (UTC, exclusive)', kind: 'date' },
  { name: 'limit', label: 'Page size', kind: 'limit' },
]

export function readFilters(params: URLSearchParams, fields: FilterField[]): { values: Record<string, string | number>; error: string | null } {
  const values: Record<string, string | number> = { limit: 50 }
  for (const name of params.keys()) {
    if (!fields.some((field) => field.name === name)) return { values, error: `Unsupported filter: ${name}. Clear filters to start again.` }
    if (params.getAll(name).length !== 1) return { values, error: `Use a single value for ${name}.` }
  }
  for (const field of fields) {
    const value = params.get(field.name)
    if (!value) continue
    if (field.kind === 'id' || field.kind === 'project' || field.kind === 'limit') {
      const number = Number(value)
      if (!Number.isSafeInteger(number) || number < 1 || (field.kind === 'limit' && number > 100)) {
        return { values, error: `${field.label} must be a positive safe integer${field.kind === 'limit' ? ' up to 100' : ''}.` }
      }
      values[field.name] = number
    } else if (field.kind === 'enum') {
      if (!field.options?.includes(value)) return { values, error: `Unsupported ${field.label.toLowerCase()}.` }
      values[field.name] = value
    } else {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) || Number.isNaN(Date.parse(value))) {
        return { values, error: `${field.label} must be a UTC timestamp ending in Z, e.g. 2026-11-01T00:00:00Z.` }
      }
      values[field.name] = value
    }
  }
  if (values.resource_iid && (!values.project_id || !values.resource_type)) {
    return { values, error: 'An issue / MR number requires both a project and resource type.' }
  }
  for (const field of fields.filter((field) => field.kind === 'date' && field.name.endsWith('_from'))) {
    const start = values[field.name]
    const end = values[field.name.replace('_from', '_before')]
    if (start && end && Date.parse(String(start)) >= Date.parse(String(end))) {
      return { values, error: 'The inclusive start must precede the exclusive end.' }
    }
  }
  return { values, error: null }
}
