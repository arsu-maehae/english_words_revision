import { BUILT_IN_DECKS } from './builtInDecks.ts'
import { deckNameError, MAX_DECK_NAME } from './deckName.ts'

const decks = [...BUILT_IN_DECKS, { id: 'mine', name: 'Travel words' }]

describe('deckNameError', () => {
  it('accepts a new name', () => {
    expect(deckNameError('Food', decks)).toBeUndefined()
    expect(deckNameError('คำเดินทาง', decks)).toBeUndefined()
  })

  it('requires a name', () => {
    expect(deckNameError('   ', decks)).toBe('required')
  })

  it('allows at most 40 characters', () => {
    expect(deckNameError('a'.repeat(MAX_DECK_NAME), decks)).toBeUndefined()
    expect(deckNameError('a'.repeat(MAX_DECK_NAME + 1), decks)).toBe('tooLong')
  })

  it('rejects a name already used, ignoring case and spaces', () => {
    expect(deckNameError('  TRAVEL Words ', decks)).toBe('duplicate')
    expect(deckNameError('oxford 3000 · a1', decks)).toBe('duplicate')
  })

  it('lets a deck keep, or re-case, its own name', () => {
    expect(deckNameError('travel WORDS', decks, 'mine')).toBeUndefined()
  })
})
