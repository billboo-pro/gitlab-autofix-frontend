import { useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { useControls } from '../controls/useControls'
import { useModels } from '../data/useModels'
import ModelSelect from '../ui/ModelSelect'
import { QueryStatus, Timestamp } from '../ui/common'

export default function Settings() {
  const auth = useAuth()
  const { catalog, settings } = useModels()
  const { controller, state } = useControls()
  const [draft, setDraft] = useState<{ model: string; revision: number } | null>(null)
  const receipt = state.intent?.spec.kind === 'set_default_model' && state.phase === 'accepted' ? state.receipt : null
  const savedModel = receipt?.result.default_model_after && (receipt.result.settings_revision ?? 0) > (settings.data?.revision ?? -1)
    ? receipt.result.default_model_after : settings.data?.default_model ?? ''
  const revision = Math.max(settings.data?.revision ?? 0, receipt?.result.settings_revision ?? 0)
  const selectedModel = draft?.model ?? savedModel
  const selected = catalog.data?.items.find((item) => item.model === selectedModel)
  const disabled = auth.stale || auth.pending || controller.blocked || settings.stale || catalog.stale
    || !!settings.error || !!catalog.error || !settings.data || !catalog.data || catalog.data.availability === 'unavailable'
  const refreshSettings = settings.refresh

  useEffect(() => {
    let applied: string | null = null
    return controller.subscribe(() => {
      const current = controller.getSnapshot()
      const accepted = current.phase === 'accepted' && current.intent?.spec.kind === 'set_default_model'
        && (current.receipt?.state === 'applied' || current.receipt?.state === 'no_op')
      if (accepted && current.receipt && current.receipt.action_id !== applied) {
        applied = current.receipt.action_id
        setDraft(null)
        void refreshSettings()
      }
    })
  }, [controller, refreshSettings])

  return <>
    <div className="page-heading"><div><p className="eyebrow">SHARED PREFERENCES</p><h1>Settings</h1>
      <p className="muted">One shared default fixing model for both dashboard users. Changes apply to new jobs only.</p></div></div>
    <QueryStatus query={settings} label="shared model settings" />
    <QueryStatus query={catalog} label="fixing models" />
    <section className="card model-controls-card mb-6" aria-labelledby="model-preferences-heading">
      <div className="card-heading"><h2 id="model-preferences-heading">Fixing model preferences</h2></div>
      <div className="p-5">
        <p className="small muted">Selecting an option does not save it. Queued, running and continued jobs keep their original model.</p>
        <form className="fixing-controls" onSubmit={(event) => {
          event.preventDefault()
          if (disabled || !selected?.available || selectedModel === savedModel) return
          controller.begin({ kind: 'set_default_model', model: selectedModel, revision: draft?.revision ?? revision },
            'Confirm default fixing model', `Save ${selectedModel} as the shared default for new work only. Existing jobs and summarization configuration will not change. No job will be started.`, 'Save default')
        }}>
          <ModelSelect label="Default fixing model" items={catalog.data?.items ?? []} value={selectedModel} disabled={disabled}
            onChange={(model) => setDraft((previous) => ({ model, revision: previous?.revision ?? revision }))} />
          <button type="submit" className="primary" disabled={disabled || !selected?.available || selectedModel === savedModel}>Save default</button>
          {draft && <button type="button" disabled={controller.blocked} onClick={() => { setDraft(null); void settings.refresh() }}>Reload saved default</button>}
        </form>
        {draft && draft.revision !== revision && <p className="notice warn mt-4" role="status">The shared default changed while you were editing. Reload the saved default before applying a new choice.</p>}
        {catalog.data?.availability === 'unavailable' && <p className="notice warn mt-4" role="status">Model catalog unavailable. Ask the local owner to refresh the configured LiteLLM inventory.</p>}
        {catalog.data?.availability === 'cached' && <p className="notice warn mt-4" role="status">Using the last complete model inventory; the latest owner refresh failed.</p>}
        <dl className="facts mt-5">
          <div><dt>Saved default</dt><dd><code>{savedModel || 'Not available'}</code></dd></div>
          <div><dt>Default updated</dt><dd><Timestamp value={settings.data?.updated_at} />{settings.data?.updated_by && <> · {settings.data.updated_by.label}</>}</dd></div>
          <div><dt>Catalog observed</dt><dd><Timestamp value={catalog.data?.observed_at} /> · {catalog.data?.items.length ?? 0} model choices</dd></div>
        </dl>
        <p className="small muted mt-5 mb-0">Compaction/summarization is managed separately and unchanged. This page does not enable automation or resume old work.</p>
      </div>
    </section>
  </>
}
