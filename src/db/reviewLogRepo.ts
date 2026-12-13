import Dexie from 'dexie'
import { syncIdOf } from '../lib/sync/stamp.ts'
import type { NewReviewLogEntry, ReviewLogEntry } from '../types/review.ts'
import { db } from './db.ts'
import { metaTables, recordWritten, watermarkFor } from './syncMeta.ts'

/**
 * Append a review log row, with its `syncId`. Call inside a transaction: see
 * syncMeta. Returns the new row's id.
 */
export async function writeLog(entry: NewReviewLogEntry): Promise<number> {
  const syncId = syncIdOf(entry)
  const buried = await db.tombstones.get(['reviewLog', syncId])
  const floor = Math.max(buried?.deletedAt ?? 0, await watermarkFor('reviewLog'))
  // A device whose clock is behind a reset must not have its new reviews erased.
  const revived = floor >= entry.reviewedAt ? { updatedAt: floor + 1 } : {}
  const id = await db.reviewLogs.add({ ...entry, syncId, ...revived })
  await recordWritten('reviewLog', [syncId])
  return id
}

/** Append a review log row. Returns its new id. */
export function add(entry: NewReviewLogEntry): Promise<number> {
  return db.transaction('rw', [db.reviewLogs, ...metaTables()], async () => writeLog(entry))
}

/** Logs with `from <= reviewedAt < to` (epoch ms), oldest first. */
export function getByDateRange(from: number, to: number): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.where('reviewedAt').between(from, to, true, false).toArray()
}

/** How many reviews there are in all. */
export function count(): Promise<number> {
  return db.reviewLogs.count()
}

/** How many reviews one card has in its history. */
export function countByCard(cardId: string): Promise<number> {
  return db.reviewLogs.where('cardId').equals(cardId).count()
}

/** One card's review history, oldest first. Uses the [cardId+reviewedAt] index. */
export function getByCard(cardId: string): Promise<ReviewLogEntry[]> {
  return db.reviewLogs
    .where('[cardId+reviewedAt]')
    .between([cardId, Dexie.minKey], [cardId, Dexie.maxKey])
    .toArray()
}
