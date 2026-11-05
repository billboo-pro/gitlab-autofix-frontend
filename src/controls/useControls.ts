import { useContext } from 'react'
import { ControlsContext } from './context'

export function useControls() {
  const value = useContext(ControlsContext)
  if (!value) throw new Error('Operator-control context is required.')
  return value
}
