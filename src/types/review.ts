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
  /** The card's due date before this review (epoch ms). */
  due: number
}

/** A review log row before the database assigns its id. */
export type NewReviewLogEntry = Omit<ReviewLogEntry, 'id'>
