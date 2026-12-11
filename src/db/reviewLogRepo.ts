import type { NewReviewLogEntry, ReviewLogEntry } from '../types/review.ts'
import { db } from './db.ts'

/** Append a review log row. Returns its new id. */
export function add(entry: NewReviewLogEntry): Promise<number> {
  return db.reviewLogs.add(entry)
}

/** Logs with `from <= reviewedAt < to` (epoch ms), oldest first. */
export function getByDateRange(from: number, to: number): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.where('reviewedAt').between(from, to, true, false).toArray()
}
