import type { BuiltInDeck, CustomDeck } from '../../types/deck.ts'
import { makeEntries, makeEntry, makeVocab } from '../vocab/testFixtures.ts'
import { getDeckWordIds } from './deckWordIds.ts'

const vocab = makeVocab([
  ...makeEntries('3000', 'A1', 3),
  ...makeEntries('3000', 'B2', 2),
  ...makeEntries('5000', 'B1', 1),
  ...makeEntries('5000', 'B2', 2),
  ...makeEntries('5000', 'C1', 2),
])

describe('getDeckWordIds: built-in decks', () => {
  const deck = (list: '3000' | '5000', levels: BuiltInDeck['filter']['levels']): BuiltInDeck => ({
    id: 'x',
    name: 'x',
    filter: { list, levels },
  })

  it('selects by list and level, in vocabulary order', () => {
    expect(getDeckWordIds(deck('3000', ['A1']), vocab)).toEqual([
      '3000-A1-0',
      '3000-A1-1',
      '3000-A1-2',
    ])
  })

  it('selects several levels', () => {
    expect(getDeckWordIds(deck('5000', ['B1', 'B2']), vocab)).toEqual([
      '5000-B1-0',
      '5000-B2-0',
      '5000-B2-1',
    ])
  })

  it('does not mix lists: 5000 B2 is not 3000 B2', () => {
    expect(getDeckWordIds(deck('3000', ['B2']), vocab)).toEqual(['3000-B2-0', '3000-B2-1'])
  })

  it('returns nothing when no entry matches', () => {
    expect(getDeckWordIds(deck('3000', ['C1']), vocab)).toEqual([])
  })
})

describe('getDeckWordIds: custom decks', () => {
  const custom = (wordIds: string[]): CustomDeck => ({
    id: 'u',
    name: 'Mine',
    description: '',
    wordIds,
    createdAt: 0,
  })

  it('returns the deck words in the deck order', () => {
    expect(getDeckWordIds(custom(['5000-C1-1', '3000-A1-0']), vocab)).toEqual([
      '5000-C1-1',
      '3000-A1-0',
    ])
  })

  it('removes duplicates and ids that are not in the vocabulary', () => {
    expect(getDeckWordIds(custom(['3000-A1-0', 'gone', '3000-A1-0']), vocab)).toEqual(['3000-A1-0'])
  })

  it('handles an empty deck', () => {
    expect(getDeckWordIds(custom([]), vocab)).toEqual([])
  })
})

describe('getDeckWordIds: a list with no levels', () => {
  const noLevel = makeEntry({ id: 'own-0001', word: 'ownone', list: 'own', level: undefined })
  const noLevel2 = makeEntry({ id: 'own-0002', word: 'owntwo', list: 'own', level: undefined })
  const mixed = makeVocab([...makeEntries('3000', 'A1', 2), noLevel, noLevel2])
  const deck = (filter: BuiltInDeck['filter']): BuiltInDeck => ({ id: 'own', name: 'Own', filter })

  it('is every entry of the list when the deck names no levels', () => {
    expect(getDeckWordIds(deck({ list: 'own' }), mixed)).toEqual(['own-0001', 'own-0002'])
  })

  it('is not part of a deck that names levels', () => {
    expect(getDeckWordIds(deck({ list: 'own', levels: ['A1'] }), mixed)).toEqual([])
  })

  it('does not take other lists', () => {
    expect(getDeckWordIds(deck({ list: '3000' }), mixed)).toEqual(['3000-A1-0', '3000-A1-1'])
  })
})
