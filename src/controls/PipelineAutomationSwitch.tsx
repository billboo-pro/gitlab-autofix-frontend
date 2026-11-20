import { useAutomation } from './useAutomation'
import { useControls } from './useControls'
import { Badge } from '../ui/common'

export default function PipelineAutomationSwitch() {
  const automation = useAutomation()
  const { controller } = useControls()
  const pipeline = automation.pipeline
  const enabled = pipeline?.enabled === true
  const allowed = enabled ? automation.pipelineOffAllowed : automation.pipelineOnAllowed
  return <section className="notice mb-6" aria-label="Pipeline automation switch">
    <div className="toolbar"><strong>Autofix failed pipelines</strong><Badge value={pipeline?.state ?? 'unknown'} />
      <button type="button" role="switch" aria-label="Autofix failed pipelines" aria-checked={enabled}
        disabled={!allowed || controller.blocked} onClick={() => {
          if (!pipeline?.runtime_id || !allowed) return
          controller.begin({ kind: 'pipeline_switch', runtimeId: pipeline.runtime_id, epoch: pipeline.epoch, enabled: !enabled },
            enabled ? 'Turn pipeline Autofix Off' : 'Turn pipeline Autofix On',
            enabled ? 'Cancel queued and running MR-autofix work and request owned agent termination. New webhook and manual work is blocked. An already-in-flight push can finish; publication is not rolled back. Read-only MR monitoring continues.'
              : 'Arm future eligible failed-pipeline work only. Closed agents, canceled jobs and previous queues are not resumed. Global owner activation and qualified release evidence remain required.',
            enabled ? 'Turn Off and stop MR agents' : 'Arm future pipeline work')
        }}>{enabled ? 'On — turn Off' : 'Off — turn On'}</button>
    </div>
    <p className="small mt-3 mb-0">Turning Off cancels queued and running MR-autofix work; webhook deliveries are acknowledged and ignored. MR monitoring stays read-only. Turning On never resumes a closed agent or old queue.</p>
    {pipeline?.state === 'stopping' && <p className="small mt-2 mb-0" role="status">Stopping MR agents; On is blocked until cleanup is confirmed.</p>}
    {!pipeline?.supported && <p className="small mt-2 mb-0">Pipeline switching requires an owner-activated, qualified Runtime. Every restart begins Off.</p>}
  </section>
}
