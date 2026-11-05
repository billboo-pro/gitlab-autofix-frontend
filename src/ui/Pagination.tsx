import type { QuerySnapshot } from '../data/polling'
import type { useCursorPage } from '../data/useCursorPage'
import { Timestamp } from './common'

export default function Pagination({ query, page }: {
  query: QuerySnapshot<{ next_cursor: string | null; observed_at: string }> & { refresh: () => Promise<void> }
  page: ReturnType<typeof useCursorPage>
}) {
  return <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
    <div className="toolbar">
      <button type="button" disabled={page.index === 0 && !query.error} onClick={() => { page.newest(); if (page.index === 0) void query.refresh() }}>Newest</button>
      <button type="button" disabled={page.index === 0} onClick={page.newer}>Newer</button>
      <button type="button" disabled={!query.data?.next_cursor || !!query.error || query.loading}
        onClick={() => { if (query.data?.next_cursor) page.older(query.data.next_cursor) }}>Older</button>
      <button type="button" disabled={query.refreshing} onClick={() => { void query.refresh() }}>Refresh</button>
    </div>
    <div className="small muted">{page.index === 0 ? 'Newest results' : `Older results ${page.index + 1} · return to Newest for new records`}
      {query.data && <div>Observed: <Timestamp value={query.data.observed_at} /></div>}</div>
  </div>
}
