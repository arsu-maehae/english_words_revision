import type { Level, ListId } from './vocab.ts'

/** A deck the user made. Stored in IndexedDB. */
export interface CustomDeck {
  /** From `newId()`. */
  id: string
  name: string
  description: string
  wordIds: string[]
  /** Epoch ms. */
  createdAt: number
  /** Epoch ms of the last write, for sync. Set by the repository. */
  updatedAt?: number
}

/** A deck derived from the vocabulary by a filter. Never stored. */
export interface BuiltInDeck {
  id: string
  name: string
  /** `levels` left out means every entry of the list, whatever its level. */
  filter: { list: ListId; levels?: Level[] }
}

export type Deck = BuiltInDeck | CustomDeck

/** Card counts for one deck (see getDeckCounts). */
export interface DeckCounts {
  total: number
  new: number
  learning: number
  review: number
  due: number
}
