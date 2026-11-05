export function humanize(value: string | null | undefined) {
  return value ? value.replaceAll('_', ' ') : 'Not recorded'
}

export function elapsedAt(since: string | null, observed: string) {
  if (!since) return 'No queued timestamp recorded'
  const delta = Date.parse(observed) - Date.parse(since)
  if (!Number.isFinite(delta) || delta < 0) return 'Unknown (missing timestamp or clock skew)'
  const seconds = Math.floor(delta / 1000)
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
  return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m`
}
