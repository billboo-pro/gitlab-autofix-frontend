import { useEffect, useState } from 'react'

export default function RetryButton({ until, disabled, onClick }: { until: number; disabled: boolean; onClick: () => void }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)))
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((until - Date.now()) / 1000))
      setRemaining(next)
      if (!next) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return <button type="button" disabled={disabled || remaining > 0} onClick={onClick}>
    {remaining ? `Retry same intent (${remaining}s)` : 'Retry same intent'}
  </button>
}
