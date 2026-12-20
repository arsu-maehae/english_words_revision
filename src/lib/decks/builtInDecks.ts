import type { BuiltInDeck, CustomDeck, Deck } from '../../types/deck.ts'
import type { LoadedVocab } from '../vocab/validateVocab.ts'

/**
 * The built-in decks. They are derived from the vocabulary by filter and never
 * stored. Together they cover every vocabulary entry exactly once.
 */
export const BUILT_IN_DECKS: readonly BuiltInDeck[] = [
  { id: 'oxford-3000-a1', name: 'Oxford 3000 · A1', filter: { list: '3000', levels: ['A1'] } },
  { id: 'oxford-3000-a2', name: 'Oxford 3000 · A2', filter: { list: '3000', levels: ['A2'] } },
  { id: 'oxford-3000-b1', name: 'Oxford 3000 · B1', filter: { list: '3000', levels: ['B1'] } },
  { id: 'oxford-3000-b2', name: 'Oxford 3000 · B2', filter: { list: '3000', levels: ['B2'] } },
  // Includes the single B1 entry in the 5000 list ("specialize").
  {
    id: 'oxford-5000-b1-b2',
    name: 'Oxford 5000 · B1–B2',
    filter: { list: '5000', levels: ['B1', 'B2'] },
  },
  { id: 'oxford-5000-c1', name: 'Oxford 5000 · C1', filter: { list: '5000', levels: ['C1'] } },
]

/**
 * The built-in decks for this vocabulary: the Oxford ones, then those of any
 * optional local data pack that is loaded. Without packs it is BUILT_IN_DECKS.
 */
export function builtInDecksFor(vocab: Pick<LoadedVocab, 'packs'>): readonly BuiltInDeck[] {
  return vocab.packs.length === 0
    ? BUILT_IN_DECKS
    : [...BUILT_IN_DECKS, ...vocab.packs.flatMap((pack) => pack.decks)]
}

export function isBuiltInDeck(deck: Deck): deck is BuiltInDeck {
  return 'filter' in deck
}

/**
 * Look a deck up by id among the built-in decks (the Oxford ones unless
 * `builtIn` says otherwise) and the given custom decks.
 */
export function findDeck(
  deckId: string,
  customDecks: readonly CustomDeck[],
  builtIn: readonly BuiltInDeck[] = BUILT_IN_DECKS,
): Deck | undefined {
  return (
    builtIn.find((deck) => deck.id === deckId) ?? customDecks.find((deck) => deck.id === deckId)
  )
}
