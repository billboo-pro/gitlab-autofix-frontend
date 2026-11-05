import { Badge, QueryStatus } from '../ui/common'
import { useAutomation } from './useAutomation'
import { useControls } from './useControls'

export default function AutomationHold() {
  const automation = useAutomation()
  const { controller } = useControls()
  const snapshot = automation.snapshot
  const state = automation.health.data?.status === 'stopping' ? 'stopping' : snapshot?.state ?? 'unknown'
  return <section className="notice mb-6" aria-label="Automation Hold">
    <div className="toolbar"><strong>Automation state</strong><Badge value={state} />
      <button type="button" disabled={!automation.holdAllowed || controller.blocked} onClick={() => {
        if (!automation.holdAllowed || !snapshot?.runtime_id) return
        controller.begin({ kind: 'hold', runtimeId: snapshot.runtime_id }, 'Confirm Automation Hold',
          'Block new admissions, launches and publication admissions. Already admitted work or a push may drain to a safe boundary. This does not cancel work, undo publication or refund attempts. Only the local OS owner can enable automation after qualification.', 'Establish hold')
      }}>Request hold</button>
    </div>
    <QueryStatus query={automation.health} label="automation state" />
    <p className="small mb-0">{state === 'stopping' ? 'Stopping and draining admitted work; ownership is retained through finalization.' : state === 'draining' ? 'Draining admitted work; this is not an instantaneous freeze.' : state === 'enabled' ? 'Execution is limited to the owner-qualified policy scope.' : 'New automation is blocked. Monitoring and authentication remain available.'} No dashboard resume or maintenance bypass.</p>
    {snapshot?.reconciliation_required && <p className="small mt-2 mb-0">Owner reconciliation is required; uncertain effects are preserved.</p>}
  </section>
}
