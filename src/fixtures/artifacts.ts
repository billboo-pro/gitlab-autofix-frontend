import type { Schema } from '../api/types'

const screenshot = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAd5SngAAAABJRU5ErkJggg=='
const png = Uint8Array.from(atob(screenshot), (value) => value.charCodeAt(0))
const json = '{"recorded_check":"passed","untrusted_note":"<img src=x onerror=alert(1)>","large_literal":9007199254740993}'

export function artifactFixtures(jobId: number): Schema<'Artifact'>[] {
  if (jobId === 4) return []
  const now = new Date().toISOString()
  const specs = [
    { id: '2ac80265-148d-4d55-9d4f-95e512c13a5c', role: 'check_result', display_name: 'Required check result', media_type: 'application/json', size_bytes: new TextEncoder().encode(json).byteLength, availability: 'available' },
    { id: '3df256ca-7111-4571-8e9b-aa18944c5bb1', role: 'browser_failure_screenshot', display_name: 'Browser failure screenshot', media_type: 'image/png', size_bytes: png.byteLength, availability: 'available' },
    { id: '4c23dd10-c796-4f52-a2ce-c9117b2c5486', role: 'check_log', display_name: 'Expired check log', media_type: 'text/plain', size_bytes: null, availability: 'expired' },
    { id: '57d99d03-2559-4f9d-925e-1160b248f741', role: 'check_result', display_name: 'Withheld native evidence', media_type: 'application/json', size_bytes: null, availability: 'withheld' },
  ] as const
  return specs.map((spec) => {
    const availability = jobId === 7 ? spec.availability : 'pending'
    return { ...spec, availability, job_id: jobId, created_at: availability === 'pending' ? null : now,
      expires_at: null, confidential: true, content_url: availability === 'available' ? `/api/v1/jobs/${jobId}/artifacts/${spec.id}` : null }
  })
}

export function artifactResponse(artifact: Schema<'Artifact'>): Response {
  const headers = { 'Content-Type': artifact.media_type, 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' }
  return new Response(artifact.media_type === 'image/png' ? png : artifact.media_type === 'application/json' ? json : 'Display-safe fixture check log.', { headers })
}
