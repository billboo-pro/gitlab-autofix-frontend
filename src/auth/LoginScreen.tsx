import { useEffect, useState } from 'react'
import { useAuth } from './useAuth'
import { ErrorNotice } from '../ui/common'
import type { Schema } from '../api/types'

function SignInButton({ retryAt, disabled }: { retryAt: number; disabled: boolean }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)))
  useEffect(() => {
    if (!retryAt) return
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
      setRemaining(next)
      if (next === 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [retryAt])
  return <button className="primary" type="submit" disabled={disabled || remaining > 0}>
    {remaining > 0 ? `Sign in (${remaining}s)` : 'Sign in'}
  </button>
}

export default function LoginScreen({ demo, demoCredentials }: { demo: boolean; demoCredentials?: Readonly<Schema<'LoginInput'>> }) {
  const auth = useAuth()
  const [password, setPassword] = useState('')
  return <main id="main-content" className="login-page" tabIndex={-1}>
    <section className="login-card">
      <div className="brand"><span className="brand-mark" aria-hidden="true">A</span> Autofix <span className="muted">/ monitoring</span></div>
      <p className="eyebrow">DASHBOARD OPERATOR ACCESS</p>
      <h1>Sign in to Autofix</h1>
      <p>Observe automation. Review the evidence. Act deliberately.</p>
      {auth.revoked && <p className="notice warn" role="status">Session revoked. Sign in again; existing automation work is unchanged.</p>}
      {auth.error && <ErrorNotice error={auth.error} />}
      {demo && <p className="notice">{demoCredentials ? <>Demo account: <code>{demoCredentials.username}</code> / <code>{demoCredentials.password}</code>. </> : 'Use only the simulated accounts in the README. '}Do not enter real credentials.</p>}
      <form onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void auth.login({ username: String(data.get('username')).trim(), password }).finally(() => setPassword(''))
      }}>
        <label>Username<input name="username" autoComplete="username" required maxLength={128} disabled={auth.pending} /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={1024}
          value={password} onChange={(event) => setPassword(event.target.value)} disabled={auth.pending} /></label>
        <SignInButton key={auth.retryAt} retryAt={auth.retryAt} disabled={auth.pending || !auth.session || auth.stale} />
      </form>
      <button className="text-button" type="button" onClick={() => { void auth.refresh() }}>Refresh session</button>
      <p className="small muted">Account provisioning and password recovery are backend-host CLI operations. Logout does not cancel admitted work.</p>
    </section>
  </main>
}
