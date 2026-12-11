import { makeEntries, makeVocab } from '../vocab/testFixtures.ts'
import type { CustomDeck } from '../../types/deck.ts'
import { BUILT_IN_DECKS, findDeck, isBuiltInDeck } from './builtInDecks.ts'
import { getDeckWordIds } from './deckWordIds.ts'

describe('BUILT_IN_DECKS', () => {
  it('has the six decks, in order', () => {
    expect(BUILT_IN_DECKS.map((d) => d.name)).toEqual([
      'Oxford 3000 · A1',
      'Oxford 3000 · A2',
      'Oxford 3000 · B1',
      'Oxford 3000 · B2',
      'Oxford 5000 · B1–B2',
      'Oxford 5000 · C1',
    ])
  })

  it('has unique ids', () => {
    expect(new Set(BUILT_IN_DECKS.map((d) => d.id)).size).toBe(BUILT_IN_DECKS.length)
  })

  it('covers every list/level combination in the data exactly once', () => {
    const vocab = makeVocab([
      ...makeEntries('3000', 'A1', 2),
      ...makeEntries('3000', 'A2', 2),
      ...makeEntries('3000', 'B1', 2),
      ...makeEntries('3000', 'B2', 2),
      ...makeEntries('5000', 'B1', 1),
      ...makeEntries('5000', 'B2', 2),
      ...makeEntries('5000', 'C1', 2),
    ])
    const all = BUILT_IN_DECKS.flatMap((deck) => getDeckWordIds(deck, vocab))
    expect(all).toHaveLength(vocab.entries.length)
    expect(new Set(all).size).toBe(vocab.entries.length)
  })
})

describe('findDeck / isBuiltInDeck', () => {
  const custom: CustomDeck = {
    id: 'uuid-1',
    name: 'Mine',
    description: '',
    wordIds: [],
    createdAt: 1,
  }

  it('finds built-in and custom decks, or nothing', () => {
    expect(findDeck('oxford-5000-c1', [custom])?.name).toBe('Oxford 5000 · C1')
    expect(findDeck('uuid-1', [custom])).toBe(custom)
    expect(findDeck('nope', [custom])).toBeUndefined()
  })

  it('tells the two kinds apart', () => {
    expect(isBuiltInDeck(BUILT_IN_DECKS[0] ?? custom)).toBe(true)
    expect(isBuiltInDeck(custom)).toBe(false)
  })
})
