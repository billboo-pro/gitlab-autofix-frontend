import type { Schema } from '../api/types'

/**
 * Plain-language meaning of a job's observed lifecycle/outcome. Derived only from
 * backend observations, never from agent assertions. "Done" requires both passing
 * Required Checks and verified worker publication, which `published` implies.
 */
export function lifecycleMeaning(job: {
  lifecycle: Schema<'JobSummary'>['lifecycle']
  outcome: Schema<'JobSummary'>['outcome']
  phase: string | null
  externalReviewPending?: boolean
}): string | null {
  if (job.lifecycle === 'queued') return 'Waiting for an available worker'
  if (job.lifecycle === 'running') {
    return job.phase ? `Running · observed phase: ${job.phase}` : 'Running'
  }
  if (job.lifecycle !== 'finished') return null
  switch (job.outcome) {
    case 'published':
      return job.externalReviewPending
        ? 'Worker delivery verified — external review pending'
        : 'Done — Required Checks passed and worker publication verified'
    case 'reported':
      return 'Reported — no code delivery'
    case 'canceled':
      return 'Canceled — not a publication rollback'
    case 'needs_human':
      return 'Needs review — a blocker or failed verification remains'
    case 'not_a_code_issue':
      return 'Needs review — not identified as a code issue'
    case 'skipped':
      return 'Skipped — no execution performed'
    case 'dry_run':
      return 'Dry run — no execution or delivery'
    default:
      return null
  }
}
