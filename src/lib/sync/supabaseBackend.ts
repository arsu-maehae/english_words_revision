/**
 * The server: one `records` table in Supabase, reached through supabase-js as
 * the signed-in user. Row Level Security (supabase/migrations) is what keeps
 * users apart; nothing here is a protection. Load it through loadSync().
 */
import {
  createClient,
  isAuthRetryableFetchError,
  type SupabaseClientOptions,
} from '@supabase/supabase-js'
import type { SyncKind, SyncRecord } from '../../types/sync.ts'
import { SyncError, type SyncBackend } from './backend.ts'
import { skewFrom } from './clockSkew.ts'
import type { SyncConfig } from './config.ts'

const TABLE = 'records'
/** Supabase returns at most 1000 rows for one request by default. */
export const PAGE_SIZE = 1000
/** A request with no answer by then has failed: nothing waits for ever. */
export const REQUEST_TIMEOUT_MS = 30_000

interface Row {
  kind: SyncKind
  key: string
  data: Record<string, unknown>
  client_updated_at: number
  deleted: boolean
  /** Server time, as text. It is the cursor, and is never parsed here. */
  updated_at: string
}

export type Client = ReturnType<typeof createSupabaseClient>

/** How far ahead of the server the device is, as each client last saw it. */
const skews = new WeakMap<object, { skew?: number }>()

export function createSupabaseClient(
  config: SyncConfig,
  options: SupabaseClientOptions<'public'> = {},
) {
  const clock: { skew?: number } = {}
  const send = options.global?.fetch
  const timedFetch: typeof fetch = async (input, init) => {
    const sentAt = Date.now()
    const response = await (send ?? fetch)(input, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    // The data API lets a browser read this header; the sign-in API doesn't.
    const skew = skewFrom(response.headers.get('date'), sentAt, Date.now())
    if (skew !== undefined) clock.skew = skew
    return response
  }
  const client = createClient(config.url, config.anonKey, {
    ...options,
    global: { ...options.global, fetch: timedFetch },
    auth: {
      // The default flow returns tokens in the URL fragment, where this app
      // keeps its routes. PKCE returns a ?code= instead.
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
      ...options.auth,
    },
  })
  skews.set(client, clock)
  return client
}

/** A failed request, as the engine understands it. */
function failure(status: number, message: string): Error {
  if (status === 401) return new SyncError('auth', message)
  // 0 is no answer at all; the rest are worth trying again later.
  if (status === 0 || status === 408 || status === 429 || status >= 500) {
    return new SyncError('offline', message)
  }
  return new Error(`Sync request failed (${String(status)}): ${message}`)
}

export function createSupabaseBackend(
  client: Client,
  userId: string,
  pageSize: number = PAGE_SIZE,
): SyncBackend {
  /**
   * Without a session, Row Level Security answers a read with no rows rather
   * than an error, which would look like an empty account.
   */
  async function requireSession(): Promise<void> {
    const { data, error } = await client.auth.getSession()
    if (error) {
      throw new SyncError(isAuthRetryableFetchError(error) ? 'offline' : 'auth', error.message)
    }
    if (data.session?.user.id !== userId) throw new SyncError('auth')
  }

  return {
    serverNow() {
      const skew = skews.get(client)?.skew
      return skew === undefined ? undefined : Date.now() - skew
    },

    async deleteAll() {
      await requireSession()
      // Row Level Security already limits this to the user's own rows.
      const { error, status } = await client.from(TABLE).delete().eq('user_id', userId).retry(false)
      if (error) throw failure(status, error.message)
    },

    async push(records) {
      await requireSession()
      const rows = records.map((record) => ({
        user_id: userId,
        kind: record.kind,
        key: record.key,
        data: record.data,
        client_updated_at: record.updatedAt,
        deleted: record.deleted,
      }))
      const { error, status } = await client
        .from(TABLE)
        .upsert(rows, { onConflict: 'user_id,kind,key' })
        // The engine decides when to try again.
        .retry(false)
      if (error) throw failure(status, error.message)
    },

    async pull(cursor) {
      await requireSession()
      let query = client
        .from(TABLE)
        .select('kind,key,data,client_updated_at,deleted,updated_at')
        .order('updated_at')
        .limit(pageSize)
      if (cursor !== null) query = query.gt('updated_at', cursor)
      const { data, error, status } = await query.retry(false)
      if (error) throw failure(status, error.message)
      const rows = data as Row[]
      return {
        records: rows.map((row): SyncRecord => ({
          kind: row.kind,
          key: row.key,
          updatedAt: row.client_updated_at,
          deleted: row.deleted,
          data: row.data,
        })),
        cursor: rows.at(-1)?.updated_at ?? cursor,
      }
    },
  }
}
