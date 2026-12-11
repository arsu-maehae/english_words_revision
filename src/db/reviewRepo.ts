import type { StoredCard } from '../types/card.ts'
import type { NewReviewLogEntry } from '../types/review.ts'
import { db } from './db.ts'

/**
 * Save one answer: the updated card and its review log row, in ONE
 * transaction, so a crash can never leave a card changed without its log (or
 * the other way round). Returns the new log row's id.
 */
export function saveReview(card: StoredCard, log: NewReviewLogEntry): Promise<number> {
  return db.transaction('rw', db.cards, db.reviewLogs, async () => {
    await db.cards.put(card)
    return db.reviewLogs.add(log)
  })
}

/** What is needed to take back one saved answer. */
export interface UndoTarget {
  cardId: string
  /** The card as it was before the answer, or undefined if the answer created it. */
  previousCard: StoredCard | undefined
  /** Id of the log row the answer added. */
  logId: number
}

/**
 * Take back one answer, in ONE transaction: put the previous card back exactly
 * as it was (or delete the card if the answer created it) and delete the log.
 */
export function undoReview({ cardId, previousCard, logId }: UndoTarget): Promise<void> {
  return db.transaction('rw', db.cards, db.reviewLogs, async () => {
    if (previousCard === undefined) await db.cards.delete(cardId)
    else await db.cards.put(previousCard)
    await db.reviewLogs.delete(logId)
  })
}
