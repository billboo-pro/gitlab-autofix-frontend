import { createContext } from 'react'
import type { Schema } from '../api/types'
import type { QuerySnapshot } from './polling'

type Query<T> = QuerySnapshot<T> & { refresh: () => Promise<void> }

export interface ModelQueries {
  catalog: Query<Schema<'ModelCatalog'>>
  settings: Query<Schema<'ModelSettings'>>
}

export const ModelsContext = createContext<ModelQueries | null>(null)
