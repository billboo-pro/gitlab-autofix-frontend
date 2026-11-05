import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArtifactContent, Schema } from '../api/types'
import { ApiError, asApiError } from '../api/errors'
import { useAuth } from '../auth/useAuth'
import { useCursorPage } from '../data/useCursorPage'
import { usePolling } from '../data/usePolling'
import { Badge, Empty, ErrorNotice, QueryStatus, Timestamp } from '../ui/common'
import ConfirmDialog from '../ui/ConfirmDialog'
import Pagination from '../ui/Pagination'

function PngPreview({ blob, name }: { blob: Blob; name: string }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    const element = image.current
    if (element) element.src = url
    return () => { element?.removeAttribute('src'); URL.revokeObjectURL(url) }
  }, [blob])
  return <img ref={image} alt={name} className="max-h-[36rem] max-w-full rounded-md border border-line object-contain" referrerPolicy="no-referrer" />
}

function ArtifactRow({ artifact }: { artifact: Schema<'Artifact'> }) {
  const { client } = useAuth()
  const [content, setContent] = useState<ArtifactContent | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [operation, setOperation] = useState<'view' | 'download'>('view')
  const request = useRef<AbortController | null>(null)
  const downloadUrls = useRef(new Set<string>())

  useEffect(() => {
    const urls = downloadUrls.current
    return () => { request.current?.abort(); urls.forEach((url) => URL.revokeObjectURL(url)); urls.clear() }
  }, [])

  async function fetchContent(intent: 'view' | 'download') {
    if (pending) return
    setConfirm(false)
    setPending(true)
    setError(null)
    setContent(null)
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const identity = client.getSessionSnapshot()
    const ownsRead = () => !controller.signal.aborted && request.current === controller
      && client.isCurrentIdentity(identity.session?.operator?.id ?? null, identity.identityGeneration)
    try {
      // Deliberately ignore content_url: only the documented job/opaque-ID endpoint is used.
      const content = await client.artifact(artifact.job_id, artifact.id, controller.signal)
      if (!ownsRead()) return
      if (content.mediaType !== artifact.media_type) throw new ApiError(0, 'invalid_response', 'Artifact media type does not match its registered manifest.')
      if (intent === 'view') setContent(content)
      else {
        const url = URL.createObjectURL(content.blob)
        downloadUrls.current.add(url)
        const link = document.createElement('a')
        link.href = url
        link.download = `${artifact.role}-${artifact.id}.${content.mediaType === 'image/png' ? 'png' : content.mediaType === 'application/json' ? 'json' : 'txt'}`
        link.click()
        setTimeout(() => {
          if (downloadUrls.current.delete(url)) URL.revokeObjectURL(url)
        }, 0)
      }
    } catch (failure) {
      if (ownsRead()) setError(asApiError(failure))
    } finally {
      // An obsolete result cannot publish evidence, but a still-mounted same-person
      // row must release its own busy latch so a new deliberate read is possible.
      if (request.current === controller && !controller.signal.aborted) setPending(false)
    }
  }

  function choose(intent: 'view' | 'download') {
    setOperation(intent)
    if (artifact.media_type === 'image/png') setConfirm(true)
    else void fetchContent(intent)
  }

  return <>
    <tr><td><strong className="break-words">{artifact.display_name}</strong><div className="small muted">{artifact.role.replaceAll('_', ' ')}</div><code className="small muted">{artifact.id}</code></td>
      <td><Badge value={artifact.availability} /></td><td className="small">{artifact.media_type}<div className="muted">{artifact.size_bytes === null ? 'Size unknown' : `${artifact.size_bytes.toLocaleString('en-US')} bytes`}</div></td>
      <td className="small"><Timestamp value={artifact.created_at} /><div className="muted">Expires: <Timestamp value={artifact.expires_at} /></div></td>
      <td><span className="badge warn">Confidential</span></td>
      <td><div className="toolbar"><button type="button" aria-label={`View ${artifact.display_name}`} disabled={pending || artifact.availability !== 'available'} onClick={() => choose('view')}>View</button>
        <button type="button" aria-label={`Download ${artifact.display_name}`} disabled={pending || artifact.availability !== 'available'} onClick={() => choose('download')}>Download</button></div>
        <ConfirmDialog open={confirm} title="Confidential PNG evidence" confirmLabel={operation === 'view' ? 'Fetch confidential PNG' : 'Download confidential PNG'}
          onDismiss={() => setConfirm(false)} onConfirm={() => { void fetchContent(operation) }}>
          <p>This screenshot is confidential and not guaranteed credential-redacted. It may contain source code, private discussions or credentials.</p>
          <p>Review only on your approved device. Do not redistribute or publish this evidence.</p>
        </ConfirmDialog>
      </td>
    </tr>
    {(content || error || pending) && <tr><td colSpan={6}>
      {pending && <p role="status">Fetching confidential evidence…</p>}
      {error && <><p className="notice warn">{error.status === 410 ? 'Artifact content expired (HTTP 410).' : error.status === 404 ? 'Artifact content not found (HTTP 404).' : error.status === 409 ? 'Artifact content withheld or unavailable (HTTP 409).' : 'Artifact content could not be fetched.'} Recorded checks and publication are unchanged.</p><ErrorNotice error={error} /></>}
      {content && <div className="rounded-lg border border-line bg-subtle p-4">
        <div className="toolbar mb-3 justify-between"><strong>{artifact.display_name}</strong><button type="button" onClick={() => setContent(null)}>Hide evidence</button></div>
        {content.mediaType === 'image/png' ? <><p className="notice warn">Confidential PNG — may contain unredacted credentials, source or discussions. Do not share.</p><PngPreview blob={content.blob} name={artifact.display_name} /></>
          : <pre role="region" aria-label={`${artifact.display_name} content`} tabIndex={0}>{content.text}</pre>}
        <p className="small muted mt-3 mb-0">Native producer evidence, not an internal job record or a canonical acceptance model. Never executed as HTML.</p>
      </div>}
    </td></tr>}
  </>
}

export default function Artifacts({ jobId }: { jobId: number }) {
  const { client, session } = useAuth()
  const page = useCursorPage()
  const load = useCallback((signal: AbortSignal) => client.artifacts(jobId, { limit: 50, cursor: page.cursor }, signal), [client, jobId, page.cursor])
  const query = usePolling(load)
  return <section className="card mb-6" aria-labelledby="artifacts-heading"><div className="card-heading"><h2 id="artifacts-heading">Registered artifacts</h2><span className="small muted">Job-owned, allowlisted evidence only</span></div><div className="p-5">
    <p className="small muted">All evidence is confidential. Expired, withheld or missing content does not turn recorded passing checks into failures. No workspace browsing.</p>
    <QueryStatus query={query} label="artifact manifest" />
    {query.data && (query.data.items.length ? <div className="table-scroll" role="region" aria-label="Artifact manifest scrollable table" tabIndex={0}><table className="data-table"><caption>Artifact manifest</caption>
      <thead><tr><th scope="col">Evidence</th><th scope="col">Availability</th><th scope="col">Type / size</th><th scope="col">Created / expires (UTC)</th><th scope="col">Sensitivity</th><th scope="col">Read content</th></tr></thead>
      <tbody>{query.data.items.map((artifact) => <ArtifactRow key={`${session?.operator?.id}:${artifact.id}:${artifact.availability}`} artifact={artifact} />)}</tbody>
    </table></div> : <Empty>No registered artifacts. Missing legacy evidence remains unavailable, not a failed check.</Empty>)}
    <Pagination query={query} page={page} />
  </div></section>
}
