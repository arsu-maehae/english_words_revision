import type { BuiltInDeck } from '../../types/deck.ts'
import type { VocabEntry } from '../../types/vocab.ts'

/** True if the entry belongs to a built-in deck: its list, and its level when the deck names levels. */
export function matchesDeckFilter(entry: VocabEntry, filter: BuiltInDeck['filter']): boolean {
  if (entry.list !== filter.list) return false
  if (filter.levels === undefined) return true
  return entry.level !== undefined && filter.levels.includes(entry.level)
}
