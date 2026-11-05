import { useContext } from 'react'
import { AutomationContext } from './automation-context'

export function useAutomation() { return useContext(AutomationContext) }
