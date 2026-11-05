import { createContext } from 'react'
import type { Schema } from '../api/types'
import type { QuerySnapshot } from './polling'

export const ProjectsContext = createContext<(QuerySnapshot<Schema<'ProjectList'>> & { refresh: () => Promise<void> }) | null>(null)
