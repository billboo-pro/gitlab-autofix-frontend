import type { Schema } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { useControls } from './useControls'
import { useAutomation } from './useAutomation'

export default function JobControls({ job, stale }: { job: Schema<'JobSummary'>; stale: boolean }) {
  const auth = useAuth()
  const { controller } = useControls()
  const automation = useAutomation()
  const disabled = !automation.changesAllowed || stale || auth.stale || auth.pending || controller.blocked
  return <div className="toolbar mt-4">
    <button type="button" disabled={disabled || !job.can_cancel || !['queued', 'running'].includes(job.lifecycle) || job.cancel_requested}
      onClick={() => controller.begin({ kind: 'cancel', jobId: job.id }, 'Confirm job cancellation',
        'Request pending or running work to stop. Acceptance is not proof that a process has stopped. Cancellation does not undo commits or MRs, and publication evidence is preserved.', 'Request cancellation')}>Cancel job</button>
    {job.can_replay === true && job.lifecycle === 'finished' && <button type="button" disabled={disabled}
      onClick={() => controller.begin({ kind: 'replay_candidate', jobId: job.id }, 'Replay preserved candidate ($0 LLM)',
        'Queue independent worker checks and publication for this job\'s preserved commit without launching the LLM. Required Checks and authority are still verified independently.', 'Replay & publish')}>Replay candidate ($0 LLM)</button>}
    {job.attention.requires_human_review === true && job.lifecycle === 'finished' && <button type="button" disabled={disabled || job.attention.acknowledged}
      onClick={() => controller.begin({ kind: 'acknowledge', jobId: job.id }, 'Mark attention seen',
        'Acknowledgment means seen, not resolved. It leaves the blocker, outcome, budget and evidence unchanged.', 'Mark seen', true)}>Mark seen</button>}
    {job.attention.acknowledged && <span className="small muted">Seen — review requirement remains.</span>}
  </div>
}
