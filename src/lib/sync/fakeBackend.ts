/**
 * An in-memory server for tests: several users, its own clock for the cursor,
 * and a connection that can be cut. It behaves like the SQL in supabase/: one
 * row per user, kind and key, and an older write never replaces a newer one.
 */
import type { SyncRecord } from '../../types/sync.ts'
import { SyncError, type PullResult, type SyncBackend } from './backend.ts'

interface Stored {
  record: SyncRecord
  /** Server time of the last write. */
  at: number
}

const copy = (record: SyncRecord): SyncRecord => JSON.parse(JSON.stringify(record)) as SyncRecord

export interface FakeClient extends SyncBackend {
  offline: boolean
  /** As when the session has expired. */
  signedOut: boolean
  /** Cut the connection half way through the n-th push from now (1 = next). */
  cutPush: number
  /** Fail the n-th pull from now (1 = next). */
  cutPull: number
  /** How far this device's clock is ahead of the server's (ms). Unset: unknown. */
  clockSkew: number | undefined
  /** Every batch this client has tried to push. */
  readonly pushes: SyncRecord[][]
}

export function createFakeServer({ pageSize = 1000 } = {}) {
  const users = new Map<string, Map<string, Stored>>()
  let clock = 0

  const tableOf = (userId: string) => {
    let table = users.get(userId)
    if (table === undefined) users.set(userId, (table = new Map<string, Stored>()))
    return table
  }

  function write(userId: string, record: SyncRecord): void {
    const table = tableOf(userId)
    const id = `${record.kind} ${record.key}`
    const old = table.get(id)
    if (old !== undefined && record.updatedAt < old.record.updatedAt) return
    table.set(id, { record: copy(record), at: ++clock })
  }

  return {
    client(userId: string): FakeClient {
      const check = () => {
        if (client.offline) throw new SyncError('offline')
        if (client.signedOut) throw new SyncError('auth')
      }
      const client: FakeClient = {
        offline: false,
        signedOut: false,
        cutPush: 0,
        cutPull: 0,
        clockSkew: undefined,
        pushes: [],
        serverNow() {
          return client.clockSkew === undefined ? undefined : Date.now() - client.clockSkew
        },
        deleteAll() {
          return Promise.resolve().then(() => {
            check()
            users.delete(userId)
          })
        },
        push(records) {
          return Promise.resolve().then(() => {
            check()
            client.pushes.push(records.map(copy))
            const cut = client.cutPush > 0 && --client.cutPush === 0
            for (const record of records.slice(0, cut ? records.length / 2 : records.length)) {
              write(userId, record)
            }
            if (cut) throw new SyncError('offline')
          })
        },
        pull(cursor): Promise<PullResult> {
          return Promise.resolve().then(() => {
            check()
            if (client.cutPull > 0 && --client.cutPull === 0) throw new SyncError('offline')
            const page = [...tableOf(userId).values()]
              .filter((row) => row.at > Number(cursor ?? 0))
              .sort((a, b) => a.at - b.at)
              .slice(0, pageSize)
            const last = page.at(-1)
            return {
              records: page.map((row) => copy(row.record)),
              cursor: last === undefined ? cursor : String(last.at),
            }
          })
        },
      }
      return client
    },
    /** What the server holds for one user. */
    records(userId: string): SyncRecord[] {
      return [...tableOf(userId).values()].map((row) => copy(row.record))
    },
    /** Put a row there directly, as another version of the app might. */
    put: write,
  }
}
