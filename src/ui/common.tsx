import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { ApiError } from '../api/errors'
import type { QuerySnapshot } from '../data/polling'
import { humanize } from './format'
import { safeWebUrl } from './links'

export function WebLink({ url, children }: { url: string | null | undefined; children: ReactNode }) {
  const href = safeWebUrl(url)
  return href ? <a href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{children}</a>
    : <span className="muted">Link unavailable / withheld</span>
}

export function Badge({ value, tone }: { value: string | null | undefined; tone?: 'good' | 'warn' | 'danger' }) {
  return <span className={`badge ${tone ?? ''}`}>{humanize(value)}</span>
}

export function Timestamp({ value }: { value: string | null | undefined }) {
  if (!value || Number.isNaN(Date.parse(value))) return <span className="muted">Not recorded</span>
  return <time dateTime={value}>{value.replace('T', ' ').replace(/\.\d+Z$/, 'Z').replace('Z', ' UTC')}</time>
}

export function ErrorNotice({ error }: { error: ApiError }) {
  return <div className="notice danger" role="alert">
    <strong>{error.message}</strong> <span className="muted">({error.code}{error.status ? ` · HTTP ${error.status}` : ''})</span>
    {error.fields.length > 0 && <ul>{error.fields.map((field, index) => <li key={index}>{field.field}: {field.message}</li>)}</ul>}
    {error.retryAfter !== null && <p>Retry after {error.retryAfter} seconds.</p>}
    {error.actionId && <p><Link to={`/actions/${encodeURIComponent(error.actionId)}`}>Inspect the recorded action</Link></p>}
    {error.relatedJobIds.length > 0 && <p>Related work: {error.relatedJobIds.map((id) => <Link className="inline-link" key={id} to={`/jobs/${id}`}>Job #{id}</Link>)}</p>}
    {error.requestId && <p className="small muted">Request reference: {error.requestId}</p>}
  </div>
}

export function QueryStatus<T>({ query, label }: { query: QuerySnapshot<T> & { refresh: () => Promise<void> }; label: string }) {
  return <>
    {query.loading && !query.data && <p role="status">Loading {label}…</p>}
    {query.error && <div className="query-error">
      {query.data && <p className="notice warn" role="status"><strong>Stale / disconnected.</strong> Retaining the last {label} snapshot; it is not current.</p>}
      {!query.data && <p className="notice warn" role="status">Disconnected — no {label} snapshot is available.</p>}
      <ErrorNotice error={query.error} />
      <button type="button" disabled={query.refreshing} onClick={() => { void query.refresh() }}>Retry refresh</button>
    </div>}
  </>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}
