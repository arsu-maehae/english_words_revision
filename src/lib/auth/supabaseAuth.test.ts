/** The adapter against the real library, with the network replaced. */
import { createSupabaseClient } from '../sync/supabaseBackend.ts'
import { AuthError } from './authBackend.ts'
import { createSupabaseAuth } from './supabaseAuth.ts'

const CONFIG = { url: 'https://example-ref.supabase.co', anonKey: 'sb_publishable_test' }
let counter = 0

interface Request {
  method: string
  url: URL
  body: Record<string, unknown> | undefined
}

type Answer = { status: number; body?: unknown } | 'no network'

const USER = { id: 'user-1', email: 'a@example.com' }
const session = (secondsLeft: number) => ({
  access_token: 'the-access-token',
  refresh_token: 'the-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
  user: USER,
})

function setup(
  answer: (request: Request) => Answer = () => ({ status: 200, body: {} }),
  storedSession?: ReturnType<typeof session>,
) {
  const requests: Request[] = []
  const fetch: typeof globalThis.fetch = (input, init) => {
    const address =
      input instanceof URL ? input.href : typeof input === 'string' ? input : input.url
    const request = {
      method: init?.method ?? 'GET',
      url: new URL(address),
      body:
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined,
    }
    requests.push(request)
    const reply = answer(request)
    if (reply === 'no network') return Promise.reject(new TypeError('Failed to fetch'))
    return Promise.resolve(
      new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
        headers: { 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' },
      }),
    )
  }
  const storageKey = `auth-test-${String(++counter)}`
  const stored = new Map<string, string>()
  if (storedSession) stored.set(storageKey, JSON.stringify(storedSession))
  const client = createSupabaseClient(CONFIG, {
    global: { fetch },
    auth: {
      storageKey,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => void stored.set(key, value),
        removeItem: (key) => void stored.delete(key),
      },
    },
  })
  return { requests, auth: createSupabaseAuth(client), hasSession: () => stored.has(storageKey) }
}

const kindOf = async (work: Promise<unknown>) => {
  const error: unknown = await work.then(
    () => 'did not fail',
    (reason: unknown) => reason,
  )
  return error instanceof AuthError ? error.kind : String(error)
}

const refusal = (status: number, code: string) => () => ({
  status,
  body: { code, error_code: code, message: code },
})

afterEach(() => {
  vi.useRealTimers()
})

describe('asking for a code', () => {
  it('asks by email, creating the account if need be, with the PKCE challenge', async () => {
    const { requests, auth } = setup()
    await auth.sendCode('a@example.com')
    expect(requests).toHaveLength(1)
    const [request] = requests
    expect(request?.method).toBe('POST')
    expect(request?.url.pathname).toBe('/auth/v1/otp')
    expect(request?.url.searchParams.has('redirect_to')).toBe(false)
    expect(request?.body).toMatchObject({ email: 'a@example.com', create_user: true })
    expect(request?.body?.code_challenge).toEqual(expect.any(String))
  })

  it.each([
    [400, 'validation_failed', 'invalid-email'],
    [429, 'over_email_send_rate_limit', 'rate-limit'],
    [429, 'over_request_rate_limit', 'rate-limit'],
    [422, 'signup_disabled', 'signup-disabled'],
    [400, 'email_address_not_authorized', 'email-not-allowed'],
    [400, 'something_new', 'unknown'],
  ])('reports %i %s as %s', async (status, code, kind) => {
    const { auth } = setup(refusal(status, code))
    expect(await kindOf(auth.sendCode('a@example.com'))).toBe(kind)
  })

  it('reports no network', async () => {
    const { auth } = setup(() => 'no network')
    expect(await kindOf(auth.sendCode('a@example.com'))).toBe('network')
  })
})

describe('verifying a code', () => {
  it('verifies as type email and keeps the session', async () => {
    const { requests, auth, hasSession } = setup(() => ({ status: 200, body: session(3600) }))
    await expect(auth.verifyCode('a@example.com', '12345678')).resolves.toEqual(USER)
    expect(requests[0]?.url.pathname).toBe('/auth/v1/verify')
    expect(requests[0]?.body).toMatchObject({
      email: 'a@example.com',
      token: '12345678',
      type: 'email',
    })
    expect(hasSession()).toBe(true)
    await expect(auth.session()).resolves.toEqual({ status: 'active', account: USER })
  })

  it('reports a wrong or expired code', async () => {
    const { auth, hasSession } = setup(refusal(403, 'otp_expired'))
    expect(await kindOf(auth.verifyCode('a@example.com', '000000'))).toBe('wrong-code')
    expect(hasSession()).toBe(false)
  })
})

describe('the session', () => {
  it('is none before anyone signs in', async () => {
    const { auth, requests } = setup()
    await expect(auth.session()).resolves.toEqual({ status: 'none' })
    expect(requests).toEqual([])
  })

  it('ends, and says so, when the server rejects the refresh', async () => {
    const { auth, hasSession } = setup(refusal(400, 'refresh_token_not_found'), session(-60))
    const ended = vi.fn()
    auth.onSessionEnded(ended)
    await expect(auth.session()).resolves.toEqual({ status: 'none' })
    await vi.waitFor(() => {
      expect(ended).toHaveBeenCalled()
    })
    expect(hasSession()).toBe(false)
  })

  it('is only unknown, not ended, when the refresh gets no answer', async () => {
    // The library retries for half a minute before giving up.
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] })
    const { auth, hasSession } = setup(() => 'no network', session(-60))
    const ended = vi.fn()
    auth.onSessionEnded(ended)
    const check = auth.session()
    await vi.advanceTimersByTimeAsync(60_000)
    await expect(check).resolves.toEqual({ status: 'offline' })
    expect(hasSession()).toBe(true)
    expect(ended).not.toHaveBeenCalled()
  })
})

describe('signing out', () => {
  it('ends this device’s session only', async () => {
    const { auth, requests, hasSession } = setup(() => ({ status: 204 }), session(3600))
    await auth.signOut()
    expect(requests).toHaveLength(1)
    expect(requests[0]?.url.pathname).toBe('/auth/v1/logout')
    expect(requests[0]?.url.searchParams.get('scope')).toBe('local')
    expect(hasSession()).toBe(false)
  })

  it('works with no network', async () => {
    const { auth, hasSession } = setup(() => 'no network', session(3600))
    await auth.signOut()
    expect(hasSession()).toBe(false)
  })
})
