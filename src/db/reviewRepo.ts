import { logStamp, syncIdOf } from '../lib/sync/stamp.ts'
import type { StoredCard } from '../types/card.ts'
import type { NewReviewLogEntry } from '../types/review.ts'
import { writeCard } from './cardRepo.ts'
import { db } from './db.ts'
import { writeLog } from './reviewLogRepo.ts'
import { bury, metaTables } from './syncMeta.ts'

const tables = () => [db.cards, db.reviewLogs, ...metaTables()]

/**
 * Save one answer: the updated card, its review log row and what must be
 * uploaded, in ONE transaction, so a crash can never leave a card changed
 * without its log (or the other way round). Returns the new log row's id.
 */
export function saveReview(card: StoredCard, log: NewReviewLogEntry): Promise<number> {
  return db.transaction('rw', tables(), async () => {
    await writeCard(card, Date.now())
    return writeLog(log)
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
 * Take back one answer, in ONE transaction: put the previous card back (or
 * delete the card if the answer created it) and delete the log. Both changes
 * are stamped as new, so that an answer already uploaded is taken back too.
 */
export function undoReview({ cardId, previousCard, logId }: UndoTarget): Promise<void> {
  return db.transaction('rw', tables(), async () => {
    const now = Date.now()
    if (previousCard === undefined) {
      const current = await db.cards.get(cardId)
      await db.cards.delete(cardId)
      await bury('card', [{ key: cardId, previous: current?.updatedAt }], now)
    } else {
      await writeCard(previousCard, now)
    }
    const log = await db.reviewLogs.get(logId)
    if (log === undefined) return
    await db.reviewLogs.delete(logId)
    await bury('reviewLog', [{ key: log.syncId ?? syncIdOf(log), previous: logStamp(log) }], now)
  })
}
