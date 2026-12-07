import { useContext, useState } from 'react'
import { ModelsContext } from './models-context'

export function useModels() {
  const models = useContext(ModelsContext)
  if (!models) throw new Error('Fixing-model context is required.')
  return models
}

export function useFixingModelSelection() {
  const queries = useModels()
  const [override, setModel] = useState<string | undefined>()
  const model = override ?? queries.settings.data?.default_model ?? ''
  const entry = queries.catalog.data?.items.find((item) => item.model === model)
  const selectable = !!queries.catalog.data && !!queries.settings.data
    && !queries.catalog.stale && !queries.settings.stale && !queries.catalog.error && !queries.settings.error
    && queries.catalog.data.availability !== 'unavailable'
  return { ...queries, model, entry, setModel, selectable, ready: selectable && entry?.available === true }
}
