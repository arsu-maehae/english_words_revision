/**
 * The bookkeeping every write to synced data goes through. Each function that
 * writes must run inside the transaction of the change it belongs to, with
 * `metaTables()` in that transaction's scope, so that data and bookkeeping are
 * saved together or not at all. Only the repositories in src/db call it.
 */
import { newId } from '../lib/id/newId.ts'
import { scopesCovering } from '../lib/sync/scopes.ts'
import { nextStamp } from '../lib/sync/stamp.ts'
import type { SyncKind, SyncState } from '../types/sync.ts'
import { db } from './db.ts'

export const SYNC_STATE_KEY = 'sync'

/** The bookkeeping tables. A function, so that it follows `db`. */
export const metaTables = () => [db.outbox, db.tombstones, db.syncState]

export async function getSyncState(): Promise<SyncState> {
  return (await db.syncState.get(SYNC_STATE_KEY)) ?? { key: SYNC_STATE_KEY, signedIn: false }
}

/**
 * Whether this device belongs to an account. One that never did keeps no
 * bookkeeping: linking it uploads everything it holds, and what it deleted
 * before then was never a reason to delete anything in the account.
 */
const isLinked = async () => (await getSyncState()).userId !== undefined

/** Note records that must be uploaded. */
export async function enqueue(kind: SyncKind, keys: readonly string[]): Promise<void> {
  if (keys.length === 0 || !(await isLinked())) return
  await db.outbox.bulkPut(keys.map((key) => ({ kind, key, rev: newId() })))
}

/** When the latest reset that erases `kind` happened, or 0. */
export async function watermarkFor(kind: SyncKind): Promise<number> {
  const scopes = scopesCovering(kind)
  const rows = await db.tombstones.bulkGet(
    scopes.map((scope): [SyncKind, string] => ['reset', scope]),
  )
  return Math.max(0, ...rows.map((row) => row?.deletedAt ?? 0))
}

/** One record about to be written or deleted, and the time of what it replaces. */
export interface Replaced {
  key: string
  previous: number | undefined
}

/** `updatedAt` for records about to be written: later than anything they replace. */
export async function stampsFor(
  kind: SyncKind,
  records: readonly Replaced[],
  now: number,
): Promise<number[]> {
  const buried = await db.tombstones.bulkGet(
    records.map(({ key }): [SyncKind, string] => [kind, key]),
  )
  const watermark = await watermarkFor(kind)
  return records.map(({ previous }, i) => nextStamp(now, previous, buried[i]?.deletedAt, watermark))
}

/** `stampsFor` for a single record. */
export async function stampFor(
  kind: SyncKind,
  key: string,
  previous: number | undefined,
  now: number,
): Promise<number> {
  const [stamp = now] = await stampsFor(kind, [{ key, previous }], now)
  return stamp
}

/** After records have been written: they are no longer deleted, and must go up. */
export async function recordWritten(kind: SyncKind, keys: readonly string[]): Promise<void> {
  await db.tombstones.bulkDelete(keys.map((key): [SyncKind, string] => [kind, key]))
  await enqueue(kind, keys)
}

/** After records have been deleted: remember it, and upload the deletion. */
export async function bury(
  kind: SyncKind,
  records: readonly Replaced[],
  now: number,
): Promise<void> {
  if (records.length === 0 || !(await isLinked())) return
  const stamps = await stampsFor(kind, records, now)
  await db.tombstones.bulkPut(
    records.map(({ key }, i) => ({ kind, key, deletedAt: stamps[i] ?? now })),
  )
  await enqueue(
    kind,
    records.map(({ key }) => key),
  )
}
