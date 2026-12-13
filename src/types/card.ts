import type { Card } from 'ts-fsrs'

/** Which side is shown first: English prompt -> Thai answer, or the reverse. */
export const DIRECTIONS = ['en-th', 'th-en'] as const
export type Direction = (typeof DIRECTIONS)[number]

/**
 * A card as stored in IndexedDB: every ts-fsrs `Card` field, with the two
 * Date fields as epoch milliseconds so they can be indexed.
 *
 * One card per word + direction. `id` is `${wordId}:${direction}`.
 */
export type StoredCard = Omit<Card, 'due' | 'last_review'> & {
  id: string
  wordId: string
  direction: Direction
  /** Epoch ms. */
  due: number
  /** Epoch ms. Absent until the first review. */
  last_review?: number
  /** Epoch ms of the last write, for sync. Set by the repository. */
  updatedAt?: number
}
