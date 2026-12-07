import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { intentTarget } from '../api/intents'
import { usePolling } from '../data/usePolling'
import { Badge, ErrorNotice, QueryStatus } from '../ui/common'
import ConfirmDialog from '../ui/ConfirmDialog'
import RetryButton from '../ui/RetryButton'
import { useControls } from './useControls'
import { useAutomation } from './useAutomation'

function FollowAction({ id }: { id: string }) {
  const { client } = useAuth()
  const { controller } = useControls()
  const load = useCallback((signal: AbortSignal) => client.action(id, signal), [client, id])
  const query = usePolling(load)
  const state = query.data?.action.state
  useEffect(() => { if (state) controller.observe(id, state) }, [controller, id, state])
  return <div className="mt-3"><QueryStatus query={query} label="accepted action" />
    {query.data && <p className="mb-0 small">Observed action: <Badge value={query.data.action.state} /> · effect <Badge value={query.data.action.result.effect} />
      {query.data.action.state === 'pending' && ' · still processing; not resubmitting'}
      {query.data.action.state === 'interrupted' && ' · interrupted; any new request must be deliberate and use a new key'}</p>}
  </div>
}

export default function ControlOverlay() {
  const auth = useAuth()
  const { state, controller } = useControls()
  const automation = useAutomation()
  const navigate = useNavigate()
  const location = useLocation()
  const navigated = useRef<string | null>(null)
  const [abandon, setAbandon] = useState(false)
  const owned = !state.intent || state.intent.principalId === auth.session?.operator?.id
  const phase = owned ? state.phase : 'idle'
  const receipt = owned ? state.receipt : null
  useEffect(() => {
    if (receipt && phase === 'accepted' && state.intent?.principalId === auth.client.getSessionSnapshot().session?.operator?.id
        && (state.intent?.spec.kind === 'start' || state.intent?.spec.kind === 'cancel')
        && navigated.current !== receipt.action_id) {
      navigated.current = receipt.action_id
      navigate(`/actions/${encodeURIComponent(receipt.action_id)}`)
    }
  }, [receipt, phase, state.intent, navigate, auth.client])
  const canRetry = phase === 'uncertain' || (phase === 'refused' && ([401, 403, 429].includes(state.error?.status ?? 0)
    || state.error?.code === 'principal_unavailable'))
  return <>
    {state.notice && <section className="notice warn mb-6" aria-label="Dashboard account change">
      <p>{state.notice}</p><div className="toolbar"><Link to="/actions">Inspect action history</Link>
        <button type="button" onClick={controller.dismissNotice}>Dismiss account-change notice</button></div>
    </section>}
    <ConfirmDialog open={phase === 'review'} title={state.title} confirmLabel={state.confirmLabel}
      onDismiss={controller.dismissReview} onConfirm={controller.confirm} busy={auth.pending || auth.stale || (
        state.intent?.spec.kind === 'set_default_model' ? false
          : state.intent?.spec.kind === 'pipeline_switch' ? state.intent.spec.enabled ? !automation.pipelineOnAllowed : !automation.pipelineOffAllowed
          : state.intent?.spec.kind === 'hold' ? !automation.holdAllowed : !automation.changesAllowed)}>
      {state.intent && <p className="font-semibold">{intentTarget(state.intent.spec)}</p>}
      <p>{state.description}</p><p className="small muted">This is a new deliberate intent. Its identity and exact input will be preserved for matching retries; no control is automatically retried.</p>
    </ConfirmDialog>
    {phase === 'sending' && <p className="notice mb-6" role="status">Sending the preserved control intent… Acceptance is not execution completion.</p>}
    {(phase === 'uncertain' || phase === 'refused') && <section className="card p-5 mb-6" aria-label="Control request status">
      <h2>{phase === 'uncertain' ? 'Control outcome unknown' : 'Control request refused / blocked'}</h2>
      {state.intent && <p>{intentTarget(state.intent.spec)}</p>}
      <p>{phase === 'uncertain' ? 'The backend may already have applied this intent. Retry the exact intent with its preserved key, or inspect action history before doing anything new.'
        : 'No additional effect was accepted for this request. The backend guard remains authoritative; inspect the recorded refusal if available.'}</p>
      {state.error && <ErrorNotice error={state.error} />}
      <div className="toolbar mt-4">{canRetry && <RetryButton key={state.retryAt} until={state.retryAt} disabled={auth.pending || auth.stale} onClick={controller.retry} />}
        {state.error?.status === 403 && <button type="button" onClick={() => { void auth.refresh() }}>Refresh session before retry</button>}
        <Link to="/actions">Inspect action history</Link>
         <button type="button" onClick={() => { if (phase === 'uncertain') setAbandon(true); else controller.clear() }}>{phase === 'uncertain' ? 'Abandon local retry…' : 'Dismiss refusal'}</button></div>
    </section>}
    {receipt && phase === 'accepted' && <section className="notice mb-6" aria-label="Recorded control request">
      <strong>Request recorded — follow the action, not a repair-completion claim.</strong>
      <p className="mt-2 mb-2">{receipt.result.message} {receipt.replayed && <span className="font-semibold">Matching replay: no additional effect.</span>}</p>
      <div className="toolbar"><Badge value={receipt.state} /><Badge value={receipt.result.effect} />
        <Link to={`/actions/${encodeURIComponent(receipt.action_id)}`}>Follow action →</Link>
        {receipt.job_id && <Link to={`/jobs/${receipt.job_id}`}>Follow job #{receipt.job_id} →</Link>}
        {(state.observedState ?? receipt.state) !== 'pending' && <button type="button" onClick={controller.clear}>Dismiss tracking</button>}
      </div>
      {location.pathname !== `/actions/${receipt.action_id}` && <FollowAction key={receipt.action_id} id={receipt.action_id} />}
    </section>}
    <ConfirmDialog open={abandon} title="Abandon this local retry?" confirmLabel="Abandon local retry" onDismiss={() => setAbandon(false)} onConfirm={() => { setAbandon(false); controller.clear() }}>
      <p>This does not cancel or undo a backend effect. The request may already be applied. Review Actions before creating a new intent; a new key may admit independent work.</p>
    </ConfirmDialog>
  </>
}
