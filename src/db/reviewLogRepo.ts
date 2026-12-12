import type { NewReviewLogEntry, ReviewLogEntry } from '../types/review.ts'
import Dexie from 'dexie'
import { db } from './db.ts'

/** Append a review log row. Returns its new id. */
export function add(entry: NewReviewLogEntry): Promise<number> {
  return db.reviewLogs.add(entry)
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
