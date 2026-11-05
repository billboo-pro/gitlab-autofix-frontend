import { describe, expect, it, vi } from 'vitest'
import { MonitoringClient } from './client'
import { ApiError } from './errors'
import { createFixtureBackend } from '../fixtures/backend'

const anonymous = {
  authenticated: false, operator: null,
  csrf_token: 'anonymous-fixture-csrf-token-0000000000', observed_at: '2026-11-01T12:00:00Z',
}
const signedIn = {
  authenticated: true,
  operator: { id: 'c19c9ac6-9a85-4424-b828-ea3fceab0e8f', username: 'operator' },
  csrf_token: 'rotated-fixture-csrf-token-000000000000', observed_at: '2026-11-01T12:00:01Z',
}

describe('browser authentication HTTP seam', () => {
  it.each([undefined, null, '', 'operator', 42])('rejects an authenticated session without a valid opaque principal ID (%s)', async (id) => {
    const client = new MonitoringClient(async () => Response.json({ ...signedIn, operator: { ...signedIn.operator, id } }))
    await expect(client.session()).rejects.toMatchObject({ code: 'invalid_response' })
    expect(client.getSessionSnapshot().session).toBeNull()
  })

  it('rejects an anonymous login success instead of claiming the authentication contract succeeded', async () => {
    const client = new MonitoringClient(async () => Response.json(anonymous))
    await client.session()
    await expect(client.login({ username: 'operator', password: 'fake' })).rejects.toMatchObject({ code: 'invalid_response' })
    expect(client.getSessionSnapshot().session?.authenticated).toBe(false)
  })

  it.each([
    { ...anonymous, operator: signedIn.operator },
    { ...signedIn, csrf_token: 'x'.repeat(257) },
  ])('rejects a session outside the existing anonymous/CSRF DTO constraints', async (session) => {
    const client = new MonitoringClient(async () => Response.json(session))
    await expect(client.session()).rejects.toMatchObject({ code: 'invalid_response' })
    expect(client.getSessionSnapshot().session).toBeNull()
  })

  it('remembers the principal through revocation and distinguishes a different ID with the same display name', async () => {
    const second = { ...signedIn, operator: { ...signedIn.operator, id: '662838c9-8085-4c01-b42e-c92f28e332e5' } }
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockResolvedValueOnce(Response.json({ error: { code: 'authentication_required', message: 'Sign in.', fields: [], related_job_ids: [] } }, { status: 401 }))
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockResolvedValueOnce(Response.json(second))
    const client = new MonitoringClient(transport)
    await client.session()
    expect(client.getSessionSnapshot().lastPrincipalId).toBe(signedIn.operator.id)
    const initialGeneration = client.getSessionSnapshot().identityGeneration
    await expect(client.health()).rejects.toMatchObject({ status: 401 })
    expect(client.getSessionSnapshot()).toMatchObject({ session: null, revoked: true, lastPrincipalId: signedIn.operator.id })
    await client.session()
    await client.login({ username: 'operator', password: 'fake' })
    expect(client.getSessionSnapshot().lastPrincipalId).toBe(signedIn.operator.id)
    expect(client.getSessionSnapshot().identityGeneration).toBeGreaterThan(initialGeneration)
    const firstPersonGeneration = client.getSessionSnapshot().identityGeneration
    await client.login({ username: 'operator', password: 'another-fake' })
    expect(client.getSessionSnapshot().lastPrincipalId).toBe(second.operator.id)
    expect(client.getSessionSnapshot().identityGeneration).toBeGreaterThan(firstPersonGeneration)
  })

  it('cancels an obsolete operational read and never returns its late success after another person signs in', async () => {
    let finishRead!: (response: Response) => void
    let readSignal: AbortSignal | undefined
    const second = { ...signedIn, operator: { id: '662838c9-8085-4c01-b42e-c92f28e332e5', username: 'invitee' } }
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockImplementationOnce((_input, init) => new Promise<Response>((resolve) => {
        finishRead = resolve
        readSignal = init?.signal ?? undefined // deliberately ignore cancellation
      }))
      .mockResolvedValueOnce(Response.json(second))
    const client = new MonitoringClient(transport)
    await client.session()
    const obsolete = client.health().catch((error: unknown) => error)
    try {
      await client.login({ username: 'invitee', password: 'fixture-invitee-password' })
      expect(readSignal?.aborted).toBe(true)
    } finally { finishRead(Response.json({ confidential_old_response: 'A' })) }
    expect(await obsolete).toMatchObject({ code: 'request_superseded' })
    expect(client.getSessionSnapshot().session).toEqual(second)
  })

  it('retains the authenticated principal visibly stale after a failed session refresh, without synthesizing logout', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockRejectedValueOnce(new TypeError('Simulated offline connection'))
    const client = new MonitoringClient(transport)
    await client.session()
    await expect(client.session()).rejects.toMatchObject({ code: 'connection_failed' })
    expect(client.getSessionSnapshot()).toMatchObject({ session: signedIn, lastPrincipalId: signedIn.operator.id, stale: true, revoked: false })
  })

  it('fences delayed consumer callbacks by principal and generation, including same-person reauthentication', async () => {
    const client = new MonitoringClient(createFixtureBackend({ authenticated: true }).fetch)
    const owner = (await client.session()).operator!.id
    const oldGeneration = client.getSessionSnapshot().identityGeneration
    expect(client.isCurrentIdentity(owner, oldGeneration)).toBe(true)
    await client.login({ username: 'operator', password: 'fixture-only-password' })
    expect(client.isCurrentIdentity(owner, oldGeneration)).toBe(false)
    const currentGeneration = client.getSessionSnapshot().identityGeneration
    expect(client.isCurrentIdentity(owner, currentGeneration)).toBe(true)
    await client.login({ username: 'invitee', password: 'fixture-invitee-password' })
    expect(client.isCurrentIdentity(owner, currentGeneration)).toBe(false)
  })

  it('bootstraps with browser credentials and sends rotated in-memory CSRF after login', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    const client = new MonitoringClient(transport)

    expect(await client.session()).toEqual(anonymous)
    expect(await client.login({ username: 'operator', password: 'fixture-password-only' })).toEqual(signedIn)
    await client.logout()

    expect(transport.mock.calls[0]).toEqual(['/api/v1/auth/session', expect.objectContaining({
      credentials: 'same-origin', cache: 'no-store',
    })])
    expect(new Headers(transport.mock.calls[1][1]?.headers).get('X-CSRF-Token')).toBe(anonymous.csrf_token)
    const logoutHeaders = new Headers(transport.mock.calls[2][1]?.headers)
    expect(logoutHeaders.get('X-CSRF-Token')).toBe(signedIn.csrf_token)
    expect(logoutHeaders.has('Cookie')).toBe(false)
    expect(logoutHeaders.has('Authorization')).toBe(false)
  })

  it('preserves extensible structured throttling errors and their retry delay', async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockResolvedValueOnce(Response.json({
        error: { code: 'new_throttle_reason', message: 'Please wait before signing in again.', fields: [], related_job_ids: [] },
        action_id: null, request_id: 'ab117036-b494-4be3-ae50-b95b751fe40f',
      }, { status: 429, headers: { 'Retry-After': '30' } }))
    const client = new MonitoringClient(transport)
    await client.session()
    const error = await client.login({ username: 'operator', password: 'fake' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 429, code: 'new_throttle_reason', retryAfter: 30,
      message: 'Please wait before signing in again.', requestId: 'ab117036-b494-4be3-ae50-b95b751fe40f',
    })
  })

  it('does not let an old read revoke a subsequently rotated login session', async () => {
    let finishRead!: (response: Response) => void
    const nextLogin = { ...signedIn, csrf_token: 'newer-fixture-csrf-token-00000000000000' }
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishRead = resolve }))
      .mockResolvedValueOnce(Response.json(nextLogin))
    const client = new MonitoringClient(transport)
    await client.session()
    await client.login({ username: 'operator', password: 'fake' })
    const oldRead = client.health().catch((error: unknown) => error)
    await client.login({ username: 'operator', password: 'fake' })
    finishRead(Response.json({ error: { code: 'authentication_required', message: 'Sign in.', fields: [], related_job_ids: [] },
      action_id: null, request_id: 'ab117036-b494-4be3-ae50-b95b751fe40f' }, { status: 401 }))
    await oldRead
    expect(client.getSessionSnapshot().session).toEqual(nextLogin)
  })

  it('aborts an outstanding session read before rotating the browser cookie at login', async () => {
    let finishRead!: (response: Response) => void
    let readSignal: AbortSignal | undefined
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockImplementationOnce((_input, init) => new Promise<Response>((resolve, reject) => {
        finishRead = resolve
        readSignal = init?.signal ?? undefined
        readSignal?.addEventListener('abort', () => reject(readSignal?.reason), { once: true })
      }))
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockResolvedValueOnce(Response.json(signedIn))
    const client = new MonitoringClient(transport)
    await client.session()
    const obsoleteRead = client.session().catch((error: unknown) => error)
    try {
      await client.login({ username: 'operator', password: 'fixture-password-only' })
      expect(readSignal?.aborted).toBe(true)
      expect(await obsoleteRead).toEqual(signedIn)
      expect(client.getSessionSnapshot().session).toEqual(signedIn)
    } finally { finishRead(Response.json(anonymous)); await obsoleteRead }
  })

  it.each(['login', 'logout'] as const)('waits for %s to settle before sending another session read', async (operation) => {
    let finishChange!: (response: Response) => void
    const finalSession = operation === 'login' ? signedIn : anonymous
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(operation === 'login' ? anonymous : signedIn))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishChange = resolve }))
      .mockResolvedValueOnce(Response.json(finalSession))
    const client = new MonitoringClient(transport)
    await client.session()
    const change = operation === 'login' ? client.login({ username: 'operator', password: 'fixture-password-only' }) : client.logout()
    const pendingSession = client.session().catch((error: unknown) => error)
    try { expect(transport).toHaveBeenCalledTimes(2) }
    finally {
      finishChange(operation === 'login' ? Response.json(signedIn) : new Response(null, { status: 204 }))
      await change
      await pendingSession
    }
    expect(await pendingSession).toEqual(finalSession)
    expect(transport).toHaveBeenCalledTimes(3)
  })

  it('releases waiting session reads after a failed login without granting authentication', async () => {
    let finishLogin!: (response: Response) => void
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishLogin = resolve }))
      .mockResolvedValueOnce(Response.json(anonymous))
    const client = new MonitoringClient(transport)
    await client.session()
    const login = client.login({ username: 'operator', password: 'fixture-password-only' }).catch((error: unknown) => error)
    const pendingSession = client.session()
    finishLogin(Response.json({ error: { code: 'login_invalid', message: 'Invalid credentials.', fields: [], related_job_ids: [] },
      action_id: null, request_id: 'ab117036-b494-4be3-ae50-b95b751fe40f' }, { status: 401 }))
    expect(await login).toMatchObject({ status: 401, code: 'login_invalid' })
    expect(await pendingSession).toEqual(anonymous)
    expect(client.getSessionSnapshot().session?.authenticated).toBe(false)
  })

  it('replaces a superseded session read even when cancellation interrupts JSON decoding', async () => {
    let decoding!: () => void
    const started = new Promise<void>((resolve) => { decoding = resolve })
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(anonymous))
      .mockImplementationOnce(async (_input, init) => {
        const response = Response.json(anonymous)
        vi.spyOn(response, 'json').mockImplementation(() => new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
          decoding()
        }))
        return response
      })
      .mockResolvedValueOnce(Response.json(signedIn))
      .mockResolvedValueOnce(Response.json(signedIn))
    const client = new MonitoringClient(transport)
    await client.session()
    const obsoleteRead = client.session().catch((error: unknown) => error)
    await started
    await client.login({ username: 'operator', password: 'fixture-password-only' })
    expect((await obsoleteRead as typeof signedIn).authenticated).toBe(true)
    expect(client.getSessionSnapshot().session).toEqual(signedIn)
  })

  it('rejects unsafe int64 values in DTOs instead of rounding a job identifier', async () => {
    const backend = createFixtureBackend({ authenticated: true })
    const transport: typeof fetch = async (input, init) => {
      const response = await backend.fetch(input, init)
      if (String(input).startsWith('/api/v1/jobs')) {
        const page = await response.json()
        page.items[0].id = Number.MAX_SAFE_INTEGER + 1
        return Response.json(page)
      }
      return response
    }
    const client = new MonitoringClient(transport)
    await client.session()
    await expect(client.jobs()).rejects.toMatchObject({ code: 'unsafe_numeric_value', status: 0 })
  })
})
