import { makeEntries, makeVocab } from '../vocab/testFixtures.ts'
import type { CustomDeck } from '../../types/deck.ts'
import { makePack } from '../packs/testFixtures.ts'
import { BUILT_IN_DECKS, builtInDecksFor, findDeck, isBuiltInDeck } from './builtInDecks.ts'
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

describe('builtInDecksFor', () => {
  it('is the six Oxford decks when there is no pack', () => {
    expect(builtInDecksFor(makeVocab([]))).toBe(BUILT_IN_DECKS)
    expect(BUILT_IN_DECKS).toHaveLength(6)
  })

  it('adds the decks of each loaded pack after them, and findDeck finds them', () => {
    const pack = makePack('extra', 2)
    const vocab = makeVocab(pack.vocab, [pack])
    const decks = builtInDecksFor(vocab)
    expect(decks.map((deck) => deck.id)).toEqual([...BUILT_IN_DECKS.map((d) => d.id), 'extra-c1'])
    expect(findDeck('extra-c1', [], decks)?.name).toBe('Pack extra · C1')
    expect(findDeck('extra-c1', [])).toBeUndefined()
    const deck = findDeck('extra-c1', [], decks)
    if (deck === undefined) throw new Error('deck not found')
    expect(getDeckWordIds(deck, vocab)).toEqual(['extra-0001', 'extra-0002'])
  })

  it('keeps every word in exactly one built-in deck, packs included', () => {
    const pack = makePack('extra', 2)
    const vocab = makeVocab(
      [...makeEntries('3000', 'A1', 2), ...makeEntries('5000', 'C1', 2), ...pack.vocab],
      [pack],
    )
    const all = builtInDecksFor(vocab).flatMap((deck) => getDeckWordIds(deck, vocab))
    expect(all).toHaveLength(vocab.entries.length)
    expect(new Set(all).size).toBe(vocab.entries.length)
  })
})
