import type { Schema } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { useControls } from './useControls'
import { useAutomation } from './useAutomation'

export default function BudgetControl({ budget, stale }: { budget: Schema<'AttemptBudget'>; stale: boolean }) {
  const auth = useAuth()
  const { controller } = useControls()
  const automation = useAutomation()
  return <button type="button" className="mt-4" disabled={!automation.changesAllowed || stale || auth.stale || auth.pending || controller.blocked || !budget.can_reset}
    onClick={() => controller.begin({ kind: 'reset_budget', projectId: budget.project_id, mrId: budget.mr_iid }, 'Confirm budget reset',
      `Reset this MR's local attempt count to zero (observed count: ${budget.attempts_used}). The backend atomically rechecks known active-work guards. Job history and pipeline claims remain; no refund, automatic start or repair authorization.`, 'Reset count to zero')}>Reset budget</button>
}
