import type { ReviewLog } from 'ts-fsrs'

/**
 * A review log row as stored in IndexedDB: every ts-fsrs `ReviewLog` field
 * with dates as epoch milliseconds. ts-fsrs's `review` date is stored as
 * `reviewedAt` (same value, indexed) rather than duplicated.
 */
export type ReviewLogEntry = Omit<ReviewLog, 'due' | 'review'> & {
  /** Auto-increment primary key. */
  id: number
  /** `StoredCard.id` of the reviewed card. */
  cardId: string
  /** When the review happened (epoch ms). */
  reviewedAt: number
  /**
   * ts-fsrs's `due` for the log (epoch ms): when the card was last scheduled
   * from, i.e. the previous review, or the card's due date for a first review.
   */
  due: number
  /**
   * Milliseconds from the card being shown to the rating, capped at
   * MAX_REVIEW_DURATION_MS (60 s) so a card left open doesn't distort stats.
   * Optional: older rows, and reviews made without the review screen, have none.
   * Not indexed (no schema change).
   */
  durationMs?: number
  /** `${cardId}@${reviewedAt}`: the same on every device. Set by the repository. */
  syncId?: string
  /**
   * Only on a log that was brought back after being deleted: it has to be newer
   * than the deletion. Otherwise a log never changes and `reviewedAt` is its time.
   */
  updatedAt?: number
}

/** A review log row before the database assigns its id. */
export type NewReviewLogEntry = Omit<ReviewLogEntry, 'id'>
