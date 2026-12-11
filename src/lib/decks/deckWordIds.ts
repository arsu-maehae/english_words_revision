import type { Deck } from '../../types/deck.ts'
import type { LoadedVocab } from '../vocab/validateVocab.ts'
import { isBuiltInDeck } from './builtInDecks.ts'

/**
 * The word ids in a deck.
 * - Built-in: every vocabulary entry matching the filter, in vocabulary order.
 * - Custom: the deck's own list, in its order, without duplicates and without
 *   ids that are not in the vocabulary.
 */
export function getDeckWordIds(deck: Deck, vocab: LoadedVocab): string[] {
  if (isBuiltInDeck(deck)) {
    const { list, levels } = deck.filter
    return vocab.entries
      .filter((entry) => entry.list === list && levels.includes(entry.level))
      .map((entry) => entry.id)
  }
  return [...new Set(deck.wordIds)].filter((id) => vocab.byId.has(id))
}
