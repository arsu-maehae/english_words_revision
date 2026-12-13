import type { Card, ReviewLog } from 'ts-fsrs'
import type { Direction, StoredCard } from '../types/card.ts'
import type { NewReviewLogEntry, ReviewLogEntry } from '../types/review.ts'

/** Card ids are `${wordId}:${direction}`. Word ids never contain ":". */
export function cardKey(wordId: string, direction: Direction): string {
  return `${wordId}:${direction}`
}

/** ts-fsrs Card -> stored shape (Dates become epoch ms). */
export function toStoredCard(wordId: string, direction: Direction, card: Card): StoredCard {
  const { due, last_review, ...rest } = card
  return {
    ...rest,
    id: cardKey(wordId, direction),
    wordId,
    direction,
    due: due.getTime(),
    // Keep the key absent (not undefined) before the first review.
    ...(last_review === undefined ? {} : { last_review: last_review.getTime() }),
  }
}

/** Stored shape -> ts-fsrs Card (epoch ms become Dates). */
export function fromStoredCard(stored: StoredCard): Card {
  const { id, wordId, direction, due, last_review, updatedAt, ...rest } = stored
  return {
    ...rest,
    due: new Date(due),
    // ts-fsrs's own new cards carry an explicit `last_review: undefined`.
    last_review: last_review === undefined ? undefined : new Date(last_review),
  }
}

/** ts-fsrs ReviewLog -> stored shape. `review` is stored as `reviewedAt`. */
export function toStoredReviewLog(cardId: string, log: ReviewLog): NewReviewLogEntry {
  const { due, review, ...rest } = log
  return { ...rest, cardId, due: due.getTime(), reviewedAt: review.getTime() }
}

/** Stored review log -> ts-fsrs ReviewLog. */
export function fromStoredReviewLog(entry: ReviewLogEntry): ReviewLog {
  const { id, cardId, reviewedAt, due, durationMs, syncId, updatedAt, ...rest } = entry
  return { ...rest, due: new Date(due), review: new Date(reviewedAt) }
}
