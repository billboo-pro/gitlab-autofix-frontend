import { useState } from 'react'
import { useProjects } from '../data/useProjects'
import { humanize } from './format'
import { readFilters } from './filter-fields'
import type { FilterField } from './filter-fields'

export default function FilterForm({ params, fields, onApply }: {
  params: URLSearchParams; fields: FilterField[]; onApply: (params: URLSearchParams) => void
}) {
  const projects = useProjects()
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((field) => [field.name, params.get(field.name) ?? (field.kind === 'limit' ? '50' : '')])))
  const [error, setError] = useState<string | null>(null)
  function update(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value,
      ...((name === 'project_id' || name === 'resource_type') && !value ? { resource_iid: '' } : {}),
    }))
  }
  return <section className="card mb-6 p-5" aria-label="History filters">
    <form className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => {
      event.preventDefault()
      const next = new URLSearchParams()
      fields.forEach((field) => { if (values[field.name]) next.set(field.name, values[field.name]) })
      const parsed = readFilters(next, fields)
      setError(parsed.error)
      if (!parsed.error) onApply(next)
    }}>
      {fields.map((field) => <label key={field.name}>{field.label}
        {field.kind === 'project' ? <select name={field.name} value={values[field.name]} onChange={(event) => update(field.name, event.target.value)}>
          <option value="">All projects</option>
          {values[field.name] && !projects.data?.items.some((project) => String(project.id) === values[field.name]) && <option value={values[field.name]}>Project #{values[field.name]} (not in current choices)</option>}
          {projects.data?.items.map((project) => <option key={project.id} value={project.id}>{project.path} · #{project.id}</option>)}
        </select> : field.kind === 'enum' ? <select name={field.name} value={values[field.name]} onChange={(event) => update(field.name, event.target.value)}>
          <option value="">All</option>{field.options?.map((option) => <option key={option} value={option}>{humanize(option)}</option>)}
        </select> : field.kind === 'limit' ? <select name={field.name} value={values[field.name]} onChange={(event) => update(field.name, event.target.value)}>
          {!['25', '50', '100'].includes(values[field.name]) && <option value={values[field.name]}>{values[field.name]}</option>}
          {[25, 50, 100].map((limit) => <option key={limit} value={limit}>{limit}</option>)}
        </select> : <input name={field.name} type={field.kind === 'id' ? 'number' : 'text'}
          min={field.kind === 'id' ? 1 : undefined} max={field.kind === 'id' ? Number.MAX_SAFE_INTEGER : undefined}
          step={field.kind === 'id' ? 1 : undefined} placeholder={field.kind === 'date' ? 'YYYY-MM-DDTHH:mm:ssZ' : undefined}
          value={values[field.name]} onChange={(event) => update(field.name, event.target.value)}
          disabled={field.name === 'resource_iid' && (!values.project_id || !values.resource_type)} />}
      </label>)}
      <div className="toolbar sm:col-span-2 xl:col-span-3"><button type="submit" className="primary">Apply filters</button>
        <button type="button" onClick={() => onApply(new URLSearchParams())}>Clear filters</button>
        <span className="small muted">Newest first · UTC start inclusive / end exclusive</span></div>
    </form>
    {error && <p className="notice danger mt-4 mb-0" role="alert">{error}</p>}
    {projects.error && <p className="small muted mt-3 mb-0">Configured-project choices are stale/unavailable. Existing filters remain unchanged.</p>}
  </section>
}
