/** The adapter against the real library, with the network replaced. */
import { SyncError } from './backend.ts'
import { syncConfig } from './config.ts'
import { loadSync } from './loadSync.ts'
import { createSupabaseBackend, createSupabaseClient } from './supabaseBackend.ts'

const CONFIG = { url: 'https://example-ref.supabase.co', anonKey: 'sb_publishable_test' }
let counter = 0

interface Request {
  method: string
  url: URL
  headers: Headers
  body: unknown
}

type Answer = { status: number; body?: unknown } | 'no network'

/** A client whose stored session belongs to `user-1`, unless told otherwise. */
function setup(answer: Answer = { status: 200, body: [] }, sessionOf: string | null = 'user-1') {
  const requests: Request[] = []
  const fetch: typeof globalThis.fetch = (input, init) => {
    const address =
      input instanceof URL ? input.href : typeof input === 'string' ? input : input.url
    requests.push({
      method: init?.method ?? 'GET',
      url: new URL(address),
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    })
    if (answer === 'no network') return Promise.reject(new TypeError('Failed to fetch'))
    return Promise.resolve(
      new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
        status: answer.status,
        headers: { 'content-type': 'application/json' },
      }),
    )
  }
  const storageKey = `test-session-${String(++counter)}`
  const stored = new Map<string, string>()
  if (sessionOf !== null) {
    stored.set(
      storageKey,
      JSON.stringify({
        access_token: 'the-access-token',
        refresh_token: 'r',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: sessionOf },
      }),
    )
  }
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
  return { requests, backend: createSupabaseBackend(client, 'user-1', 2) }
}

const record = {
  kind: 'ignoredWord' as const,
  key: 'dog',
  updatedAt: 1700000000000,
  deleted: false,
  data: { wordId: 'dog', ignoredAt: 1 },
}

const serverRow = (key: string, at: string) => ({
  kind: 'ignoredWord',
  key,
  data: { wordId: key, ignoredAt: 1 },
  client_updated_at: 5,
  deleted: false,
  updated_at: at,
})

async function kindOfFailure(work: Promise<unknown>): Promise<string> {
  const error: unknown = await work.then(
    () => new Error('did not fail'),
    (reason: unknown) => reason,
  )
  return error instanceof SyncError ? error.kind : String(error)
}

describe('push', () => {
  it('upserts the rows as the signed-in user, keyed by user, kind and key', async () => {
    const { requests, backend } = setup({ status: 201 })
    await backend.push([record])
    expect(requests).toHaveLength(1)
    const [request] = requests
    expect(request?.method).toBe('POST')
    expect(request?.url.pathname).toBe('/rest/v1/records')
    expect(request?.url.searchParams.get('on_conflict')).toBe('user_id,kind,key')
    expect(request?.headers.get('prefer')).toContain('resolution=merge-duplicates')
    expect(request?.headers.get('apikey')).toBe(CONFIG.anonKey)
    expect(request?.headers.get('authorization')).toBe('Bearer the-access-token')
    expect(request?.body).toEqual([
      {
        user_id: 'user-1',
        kind: 'ignoredWord',
        key: 'dog',
        data: record.data,
        client_updated_at: record.updatedAt,
        deleted: false,
      },
    ])
  })
})

describe('pull', () => {
  it('asks for the oldest changes first, and hands back the server time as cursor', async () => {
    const at = '2026-03-05T09:00:00.123456+00:00'
    const { requests, backend } = setup({
      status: 200,
      body: [serverRow('a', '2026-03-05T09:00:00.000001+00:00'), serverRow('b', at)],
    })
    const page = await backend.pull(null)
    expect(page.cursor).toBe(at)
    expect(page.records.map((r) => [r.key, r.updatedAt])).toEqual([
      ['a', 5],
      ['b', 5],
    ])
    const query = requests[0]?.url.searchParams
    expect(query?.get('order')).toBe('updated_at.asc')
    expect(query?.get('limit')).toBe('2')
    expect(query?.has('updated_at')).toBe(false)
  })

  it('asks only for what came after the cursor, and keeps it when nothing did', async () => {
    const { requests, backend } = setup()
    const at = '2026-03-05T09:00:00.123456+00:00'
    expect(await backend.pull(at)).toEqual({ records: [], cursor: at })
    expect(requests[0]?.url.searchParams.get('updated_at')).toBe(`gt.${at}`)
  })
})

describe('failures', () => {
  const cases: [string, Answer, string][] = [
    ['no network', 'no network', 'offline'],
    ['a server error', { status: 503, body: { message: 'down' } }, 'offline'],
    ['rate limiting', { status: 429, body: { message: 'slow down' } }, 'offline'],
    ['a rejected token', { status: 401, body: { message: 'expired' } }, 'auth'],
  ]
  it.each(cases)('%s', async (_, answer, kind) => {
    for (const run of ['push', 'pull'] as const) {
      const { requests, backend } = setup(answer)
      const work = run === 'push' ? backend.push([record]) : backend.pull(null)
      expect(await kindOfFailure(work)).toBe(kind)
      // Once: the engine decides when to try again.
      expect(requests).toHaveLength(1)
    }
  })

  it('a refused request is an ordinary error', async () => {
    const { backend } = setup({ status: 400, body: { message: 'bad row' } })
    expect(await kindOfFailure(backend.push([record]))).toContain('400')
  })

  it.each([
    ['no session', null],
    ['someone else’s session', 'user-2'],
  ])('with %s nothing is requested', async (_, sessionOf) => {
    const { requests, backend } = setup({ status: 200, body: [] }, sessionOf)
    expect(await kindOfFailure(backend.pull(null))).toBe('auth')
    expect(await kindOfFailure(backend.push([record]))).toBe('auth')
    expect(requests).toEqual([])
  })
})

describe('the server’s clock and deleting everything', () => {
  it('deletes this user’s rows', async () => {
    const { requests, backend } = setup({ status: 204 })
    await backend.deleteAll()
    expect(requests).toHaveLength(1)
    expect(requests[0]?.method).toBe('DELETE')
    expect(requests[0]?.url.pathname).toBe('/rest/v1/records')
    expect(requests[0]?.url.searchParams.get('user_id')).toBe('eq.user-1')
  })

  it('deletes nothing without a session', async () => {
    const { requests, backend } = setup({ status: 204 }, null)
    expect(await kindOfFailure(backend.deleteAll())).toBe('auth')
    expect(requests).toEqual([])
  })

  it('reads the server’s time from the Date header', async () => {
    const serverTime = 'Sun, 13 Dec 2026 11:00:00 GMT'
    const client = createSupabaseClient(CONFIG, {
      global: {
        fetch: () => Promise.resolve(new Response('[]', { headers: { date: serverTime } })),
      },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const backend = createSupabaseBackend(client, 'user-1')
    expect(backend.serverNow()).toBeUndefined()
    await client.from('records').select()
    const estimate = backend.serverNow() ?? 0
    expect(Math.abs(estimate - Date.parse(serverTime))).toBeLessThan(2000)
  })

  it('gives every request a time limit', async () => {
    let signal: AbortSignal | null | undefined
    const client = createSupabaseClient(CONFIG, {
      global: {
        fetch: (_, init) => {
          signal = init?.signal
          return Promise.resolve(new Response('[]'))
        },
      },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    await client.from('records').select()
    expect(signal).toBeInstanceOf(AbortSignal)
  })
})

describe('configuration', () => {
  it('needs both the address and the key', () => {
    expect(syncConfig({})).toBeNull()
    expect(syncConfig({ VITE_SUPABASE_URL: CONFIG.url })).toBeNull()
    expect(syncConfig({ VITE_SUPABASE_ANON_KEY: CONFIG.anonKey })).toBeNull()
    expect(syncConfig({ VITE_SUPABASE_URL: ' ', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull()
    expect(
      syncConfig({ VITE_SUPABASE_URL: CONFIG.url, VITE_SUPABASE_ANON_KEY: CONFIG.anonKey }),
    ).toEqual(CONFIG)
  })

  it('loads the adapter only when configured', async () => {
    expect(loadSync(null)).toBeNull()
    const loaded = await loadSync(CONFIG)
    expect(loaded?.config).toEqual(CONFIG)
    expect(loaded?.createSupabaseBackend).toBe(createSupabaseBackend)
  })
})
