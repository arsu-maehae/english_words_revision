import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import type { DeckCounts } from '../../types/deck.ts'

export const EMPTY_COUNTS: DeckCounts = { total: 0, new: 0, learning: 0, review: 0, due: 0 }

/**
 * Count a deck's cards in one direction.
 *
 * A word with no stored card in that direction is new (cards are created
 * lazily, the first time a word is studied). Duplicate ids count once.
 *
 * - total:    words in the deck
 * - new:      no card yet, or a card still in State.New
 * - learning: State.Learning or State.Relearning
 * - review:   State.Review
 * - due:      started cards (not new) with due <= now, whatever their state
 */
export function getDeckCounts(
  wordIds: readonly string[],
  cards: readonly StoredCard[],
  direction: Direction,
  now: number,
): DeckCounts {
  const cardByWord = new Map<string, StoredCard>()
  for (const card of cards) {
    if (card.direction === direction) cardByWord.set(card.wordId, card)
  }

  const counts: DeckCounts = { ...EMPTY_COUNTS }
  for (const wordId of new Set(wordIds)) {
    counts.total += 1
    const card = cardByWord.get(wordId)
    if (card === undefined || card.state === State.New) {
      counts.new += 1
      continue
    }
    if (card.state === State.Review) counts.review += 1
    else counts.learning += 1
    if (card.due <= now) counts.due += 1
  }
  return counts
}

/** Add up counts, e.g. across the enabled study directions. */
export function sumDeckCounts(all: readonly DeckCounts[]): DeckCounts {
  return all.reduce<DeckCounts>(
    (sum, c) => ({
      total: sum.total + c.total,
      new: sum.new + c.new,
      learning: sum.learning + c.learning,
      review: sum.review + c.review,
      due: sum.due + c.due,
    }),
    { ...EMPTY_COUNTS },
  )
}
