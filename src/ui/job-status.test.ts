import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/types'
import { lifecycleMeaning } from './job-status'

type Lifecycle = Schema<'JobSummary'>['lifecycle']
type Outcome = Schema<'JobSummary'>['outcome']

function meaning(lifecycle: Lifecycle, outcome: Outcome, phase: string | null = null) {
  return lifecycleMeaning({ lifecycle, outcome, phase })
}

describe('observed lifecycle meaning', () => {
  it('maps backend observations to the required plain-language meanings', () => {
    expect(meaning('queued', null)).toBe('Waiting for an available worker')
    expect(meaning('running', null, 'worker_checks')).toBe('Running · observed phase: worker_checks')
    expect(meaning('running', null)).toBe('Running')
    expect(meaning('finished', 'published')).toBe(
      'Done — Required Checks passed and worker publication verified',
    )
    expect(
      lifecycleMeaning({
        lifecycle: 'finished',
        outcome: 'published',
        phase: 'finalizing',
        externalReviewPending: true,
      }),
    ).toBe('Worker delivery verified — external review pending')
    expect(meaning('finished', 'reported')).toBe('Reported — no code delivery')
    expect(meaning('finished', 'canceled')).toBe('Canceled — not a publication rollback')
    expect(meaning('finished', 'needs_human')).toContain('Needs review')
    expect(meaning('finished', 'not_a_code_issue')).toContain('Needs review')
    expect(meaning('finished', 'skipped')).toContain('Skipped')
    expect(meaning('finished', 'dry_run')).toContain('Dry run')
    expect(meaning('unknown', null)).toBeNull()
  })
})
