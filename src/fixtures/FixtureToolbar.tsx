import { useState } from 'react'
import type { FixtureBackend } from './backend'

export default function FixtureToolbar({ backend }: { backend: FixtureBackend }) {
  const [scenario, setScenario] = useState('connected')
  return <div className="toolbar mt-2">
    <label className="flex items-center gap-2 text-xs">Fixture scenario<select className="mt-0 min-h-0 w-auto py-1" value={scenario} onChange={(event) => {
      const next = event.target.value
      setScenario(next)
      backend.setDisconnected(next === 'disconnected')
      backend.setHealthStatus(next === 'degraded' ? 'degraded' : 'healthy')
      window.dispatchEvent(new Event('online'))
    }}><option value="connected">Connected</option><option value="disconnected">Disconnected</option><option value="degraded">Degraded health</option></select></label>
    <button type="button" className="py-1 text-xs" disabled={scenario === 'disconnected'} onClick={() => { backend.revoke(); window.dispatchEvent(new Event('online')) }}>Simulate session revocation</button>
    <span className="text-xs">Legacy job #4 · canceled + verified publication job #7 · fixture state resets on reload</span>
  </div>
}
