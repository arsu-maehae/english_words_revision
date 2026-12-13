/**
 * What the sync engine reads and writes. Nothing here is loaded until a device
 * syncs. Changes that come from the account are applied WITHOUT being queued for
 * upload, so they are not sent back.
 */
import { liveQuery } from 'dexie'
import type { BackupData } from '../lib/backup/format.ts'
import { clampStamps } from '../lib/sync/clockSkew.ts'
import { decide, compareRecords } from '../lib/sync/merge.ts'
import {
  deletedRecord,
  isValidRecord,
  keyOf,
  ROW_KINDS,
  stampOf,
  TABLE_OF,
  toRecord,
  toRow,
  type RowKind,
  type Rows,
} from '../lib/sync/records.ts'
import { RESET_SCOPES } from '../lib/sync/scopes.ts'
import { nextStamp } from '../lib/sync/stamp.ts'
import type { ReviewLogEntry } from '../types/review.ts'
import { SETTINGS_KEY, SYNCED_SETTINGS, type StoredSettings } from '../types/settings.ts'
import type {
  OutboxEntry,
  ResetScope,
  SyncKind,
  SyncRecord,
  SyncState,
  Tombstone,
} from '../types/sync.ts'
import { db } from './db.ts'
import { enqueue, getSyncState, SYNC_STATE_KEY, watermarkFor } from './syncMeta.ts'

type Live = SyncRecord & { kind: RowKind }

export const getState = getSyncState

async function saveState(patch: Partial<SyncState>): Promise<void> {
  await db.syncState.put({ ...(await getSyncState()), ...patch, key: SYNC_STATE_KEY })
}

async function allRows<K extends RowKind>(kind: K): Promise<Rows[K][]> {
  return (await db.table(TABLE_OF[kind]).toArray()) as Rows[K][]
}

/** Above this many keys, reading every log once beats looking each one up. */
const MANY_LOGS = 200

async function logsBySyncId(keys: string[]): Promise<ReviewLogEntry[]> {
  if (keys.length <= MANY_LOGS) return db.reviewLogs.where('syncId').anyOf(keys).toArray()
  const wanted = new Set(keys)
  return (await db.reviewLogs.toArray()).filter((log) => wanted.has(log.syncId ?? ''))
}

/** The rows held under these keys. */
async function rowsByKey(kind: RowKind, keys: string[]): Promise<Map<string, Rows[RowKind]>> {
  const rows: (Rows[RowKind] | undefined)[] =
    kind === 'reviewLog'
      ? await logsBySyncId(keys)
      : ((await db.table(TABLE_OF[kind]).bulkGet(keys)) as (Rows[RowKind] | undefined)[])
  return new Map(
    rows.filter((row) => row !== undefined).map((row) => [keyOf(kind, row), row] as const),
  )
}

/** What this device holds under each key: a deletion, a row, or nothing. */
async function localRecords(kind: RowKind, keys: string[]): Promise<(SyncRecord | undefined)[]> {
  const buried = await db.tombstones.bulkGet(keys.map((key): [SyncKind, string] => [kind, key]))
  const rows = await rowsByKey(kind, keys)
  return keys.map((key, i) => {
    const tombstone = buried[i]
    if (tombstone !== undefined) return deletedRecord(kind, key, tombstone.deletedAt)
    const row = rows.get(key)
    return row === undefined ? undefined : toRecord(kind, row)
  })
}

async function removeRows(kind: RowKind, keys: string[]): Promise<void> {
  if (keys.length === 0) return
  if (kind === 'reviewLog') {
    const found = await logsBySyncId(keys)
    await db.reviewLogs.bulkDelete(found.map((log) => log.id))
  } else if (kind !== 'settings') await db.table(TABLE_OF[kind]).bulkDelete(keys)
}

/** Put live records into their table. Settings keep their device-local fields. */
async function writeRows(kind: RowKind, records: readonly Live[]): Promise<void> {
  if (records.length === 0) return
  const rows = records.map(toRow)
  if (kind === 'settings') {
    const current = await db.settings.get(SETTINGS_KEY)
    await db.settings.put({ ...current, ...(rows[0] as StoredSettings) })
  } else if (kind === 'reviewLog') {
    const existing = await logsBySyncId(records.map((record) => record.key))
    const ids = new Map(existing.map((log) => [log.syncId, log.id]))
    await db.table(TABLE_OF[kind]).bulkPut(
      rows.map((row, i) => {
        const id = ids.get(records[i]?.key)
        return id === undefined ? row : { ...row, id }
      }),
    )
  } else {
    await db.table(TABLE_OF[kind]).bulkPut(rows)
  }
}

const pairs = (kind: SyncKind, records: readonly { key: string }[]) =>
  records.map(({ key }): [SyncKind, string] => [kind, key])

const tombstonesAt = (kind: SyncKind, keys: string[], deletedAt: number): Tombstone[] =>
  keys.map((key) => ({ kind, key, deletedAt }))

/**
 * A reset made on another device: erase what it covers and is not newer than it,
 * and delete those from the account too, in case the resetting device never saw
 * them.
 */
async function applyReset(remote: SyncRecord): Promise<void> {
  const scope = remote.key as ResetScope
  const local = await db.tombstones.get(['reset', scope])
  if (local !== undefined && local.deletedAt >= remote.updatedAt) {
    if (local.deletedAt > remote.updatedAt) await enqueue('reset', [scope])
    else await db.outbox.delete(['reset', scope])
    return
  }
  await db.tombstones.put({ kind: 'reset', key: scope, deletedAt: remote.updatedAt })
  await db.outbox.delete(['reset', scope])
  for (const kind of RESET_SCOPES[scope] as RowKind[]) {
    const erased = (await allRows(kind))
      .filter((row) => (stampOf(kind, row) ?? 0) <= remote.updatedAt)
      .map((row) => keyOf(kind, row))
    await removeRows(kind, erased)
    await db.tombstones.bulkPut(tombstonesAt(kind, erased, remote.updatedAt))
    await enqueue(kind, erased)
  }
}

async function applyKind(kind: RowKind, remotes: readonly Live[]): Promise<void> {
  if (remotes.length === 0) return
  const locals = await localRecords(
    kind,
    remotes.map((record) => record.key),
  )
  const watermark = await watermarkFor(kind)
  const written: Live[] = []
  const deleted: Live[] = []
  const settled: Live[] = []
  const ours: string[] = []
  const erased: string[] = []
  remotes.forEach((remote, i) => {
    const decision = decide(locals[i], remote, watermark)
    if (decision === 'keep-local') ours.push(remote.key)
    else if (decision === 'erased') erased.push(remote.key)
    else {
      settled.push(remote)
      if (decision === 'take-remote') (remote.deleted ? deleted : written).push(remote)
    }
  })

  await writeRows(kind, written)
  await db.tombstones.bulkDelete(pairs(kind, written))
  await removeRows(
    kind,
    deleted.map((record) => record.key),
  )
  await db.tombstones.bulkPut(
    deleted.map((record) => ({ kind, key: record.key, deletedAt: record.updatedAt })),
  )
  await removeRows(kind, erased)
  await db.tombstones.bulkPut(tombstonesAt(kind, erased, watermark))
  await db.outbox.bulkDelete(pairs(kind, settled))
  await enqueue(kind, [...ours, ...erased])
}

/**
 * Apply one page of pulled records and move the cursor past it, together or not
 * at all. A record that fails its checks is left out.
 */
export function applyRemote(records: readonly SyncRecord[], cursor: string | null): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    // One version of each: the last, which is the latest on the server.
    const valid = [
      ...new Map(
        records.filter(isValidRecord).map((record) => [`${record.kind} ${record.key}`, record]),
      ).values(),
    ]
    // Resets first: what else is on the page is then judged against them.
    for (const record of valid) {
      if (record.kind === 'reset') await applyReset(record)
    }
    for (const kind of ROW_KINDS) {
      await applyKind(
        kind,
        valid.filter((record): record is Live => record.kind === kind),
      )
    }
    if (cursor !== null) await saveState({ cursor })
  })
}

/**
 * Tie this device to an account. The first time, everything on it is queued for
 * upload, so that it is merged with what the account holds. Returns false, and
 * changes nothing, if the data belongs to a different account.
 */
export function link(userId: string): Promise<boolean> {
  return db.transaction('rw', db.tables, async () => {
    const state = await getSyncState()
    if (state.userId !== undefined && state.userId !== userId) return false
    await saveState({ userId, signedIn: true })
    if (state.userId === undefined) {
      for (const kind of ROW_KINDS) {
        const keys = (await allRows(kind))
          .filter((row) => stampOf(kind, row) !== undefined)
          .map((row) => keyOf(kind, row))
        await enqueue(kind, keys)
      }
    }
    return true
  })
}

/**
 * The first sign-in: link the device and merge it with everything the account
 * holds, in one transaction. Nothing on the device is lost: what the account
 * deleted or reset was never this device's copy, so its own rows are put back,
 * dated just after the deletion. Returns false for another account's data.
 */
export function joinAccount(
  userId: string,
  records: readonly SyncRecord[],
  cursor: string | null,
): Promise<boolean> {
  return db.transaction('rw', db.tables, async () => {
    const own: [RowKind, Rows[RowKind][]][] = []
    for (const kind of ROW_KINDS) {
      if (kind !== 'settings') own.push([kind, await allRows(kind)])
    }
    if (!(await link(userId))) return false
    await applyRemote(records, cursor)
    // Only a deletion can have taken something of ours away.
    if (!records.some((record) => record.deleted)) return true
    for (const [kind, rows] of own) await mergeKind(kind, rows, (deletedAt) => deletedAt + 1)
    return true
  })
}

export function pendingEntries(): Promise<OutboxEntry[]> {
  return db.outbox.toArray()
}

/** What to send for these entries, in their order. One with nothing is left out. */
export function recordsFor(entries: readonly OutboxEntry[]): Promise<SyncRecord[]> {
  return db.transaction('r', db.tables, async () => {
    const found = new Map<string, SyncRecord>()
    const name = (kind: SyncKind, key: string) => `${kind} ${key}`
    for (const kind of ROW_KINDS) {
      const keys = entries.filter((entry) => entry.kind === kind).map((entry) => entry.key)
      if (keys.length === 0) continue
      for (const record of await localRecords(kind, keys)) {
        if (record !== undefined) found.set(name(record.kind, record.key), record)
      }
    }
    for (const entry of entries) {
      if (entry.kind !== 'reset') continue
      const marker = await db.tombstones.get(['reset', entry.key])
      if (marker !== undefined) {
        found.set(name('reset', entry.key), deletedRecord('reset', entry.key, marker.deletedAt))
      }
    }
    return entries
      .map((entry) => found.get(name(entry.kind, entry.key)))
      .filter((record) => record !== undefined)
  })
}

/**
 * Bring what is waiting to be sent back from the future: nothing may be dated
 * later than `max`. The rows here are changed too, or this device would go on
 * disagreeing with the account about them.
 */
export function clampOutbox(max: number): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    const records = await recordsFor(await db.outbox.toArray())
    const moved = clampStamps(
      records.map((record) => record.updatedAt),
      max,
    )
    const logs: SyncRecord[] = []
    for (const record of records) {
      const stamp = moved.get(record.updatedAt)
      if (stamp === undefined) continue
      const { kind, key, deleted } = record
      if (deleted) await db.tombstones.update([kind, key], { deletedAt: stamp })
      else if (kind === 'reviewLog') logs.push(record)
      else if (kind !== 'reset') {
        await db.table(TABLE_OF[kind]).update(key, { updatedAt: stamp })
      }
    }
    if (logs.length === 0) return
    const rows = await logsBySyncId(logs.map((record) => record.key))
    const stamps = new Map(logs.map((record) => [record.key, moved.get(record.updatedAt)]))
    await db.reviewLogs.bulkPut(
      rows.map((row) => ({ ...row, updatedAt: stamps.get(row.syncId ?? '') })),
    )
  })
}

/** Whether there is any row here that a first sign-in would have to merge. */
export async function hasRowsToMerge(): Promise<boolean> {
  for (const kind of ROW_KINDS) {
    if ((await allRows(kind)).some((row) => stampOf(kind, row) !== undefined)) return true
  }
  return false
}

/** Calls back with the sync state whenever it changes, in this tab or another. */
export function watchSyncState(listener: (state: SyncState) => void): () => void {
  const subscription = liveQuery(getSyncState).subscribe({ next: listener })
  return () => {
    subscription.unsubscribe()
  }
}

/** The same for what is waiting to be uploaded. */
export function watchOutbox(listener: (entries: OutboxEntry[]) => void): () => void {
  const subscription = liveQuery(() => db.outbox.toArray()).subscribe({ next: listener })
  return () => {
    subscription.unsubscribe()
  }
}

/** Forget entries that have been sent, unless written again in the meantime. */
export function acknowledge(entries: readonly OutboxEntry[]): Promise<void> {
  return db.transaction('rw', db.outbox, async () => {
    const keys = entries.map(({ kind, key }): [SyncKind, string] => [kind, key])
    const current = await db.outbox.bulkGet(keys)
    await db.outbox.bulkDelete(keys.filter((_, i) => current[i]?.rev === entries[i]?.rev))
  })
}

export function markSynced(now: number): Promise<void> {
  return db.transaction('rw', db.syncState, () => saveState({ lastSyncAt: now }))
}

/** A settings row without the synced fields and their time. */
function deviceLocal(row: StoredSettings): StoredSettings {
  const synced: readonly string[] = [...SYNCED_SETTINGS, 'updatedAt']
  return Object.fromEntries(
    Object.entries(row).filter(([field]) => !synced.includes(field)),
  ) as StoredSettings
}

/**
 * Put rows of this device's own (from a backup, or from before it signed in)
 * together with what is here now: the newer version stays. A row that was
 * deleted in the meantime comes back, dated by `revivedAt`.
 */
async function mergeKind(
  kind: RowKind,
  rows: Rows[RowKind][],
  revivedAt: (deletedAt: number) => number,
): Promise<void> {
  const incoming = rows
    .map((row) => toRecord(kind, row) as Live | undefined)
    .filter((record) => record !== undefined)
  if (incoming.length === 0) return
  const locals = await localRecords(
    kind,
    incoming.map((record) => record.key),
  )
  const watermark = await watermarkFor(kind)
  const written: Live[] = []
  incoming.forEach((record, i) => {
    const local = locals[i]
    if (local !== undefined && !local.deleted) {
      if (compareRecords(record, local) > 0) written.push(record)
      return
    }
    // Brought back: newer than the deletion.
    const deletedAt = Math.max(local?.updatedAt ?? 0, watermark)
    written.push(
      deletedAt > 0 && deletedAt >= record.updatedAt
        ? { ...record, updatedAt: revivedAt(deletedAt) }
        : record,
    )
  })
  await writeRows(kind, written)
  await db.tombstones.bulkDelete(pairs(kind, written))
  await enqueue(
    kind,
    written.map((record) => record.key),
  )
}

/**
 * Restore while signed in: put the backup together with what is here, losing
 * nothing. Where both have a record the newer one stays. Device-local settings
 * come from the backup.
 */
export function mergeBackup(data: BackupData, now: number): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    for (const kind of ROW_KINDS) {
      if (kind === 'settings') continue
      await mergeKind(kind, data[TABLE_OF[kind]], (deletedAt) => nextStamp(now, deletedAt))
    }
    const [incoming] = data.settings
    if (incoming === undefined) return
    const current = await db.settings.get(SETTINGS_KEY)
    const newer = (incoming.updatedAt ?? 0) > (current?.updatedAt ?? 0)
    // An older backup brings its device-local settings only.
    await db.settings.put(
      newer || current === undefined
        ? { ...current, ...incoming }
        : { ...current, ...deviceLocal(incoming) },
    )
    if (newer) await enqueue('settings', [SETTINGS_KEY])
  })
}
