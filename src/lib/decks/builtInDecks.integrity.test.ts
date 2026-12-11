import rawVocab from '../../data/vocab.json?raw'
import { EXPECTED_VOCAB_COUNT } from '../vocab/constants.ts'
import { validateVocab } from '../vocab/validateVocab.ts'
import { BUILT_IN_DECKS } from './builtInDecks.ts'
import { getDeckWordIds } from './deckWordIds.ts'

/** Against the real, committed vocabulary: the six decks partition it exactly. */
describe('built-in decks over the real vocabulary', () => {
  const vocab = validateVocab(JSON.parse(rawVocab), EXPECTED_VOCAB_COUNT)
  const sizes = BUILT_IN_DECKS.map((deck) => getDeckWordIds(deck, vocab).length)

  it('have the expected sizes', () => {
    expect(sizes).toEqual([1054, 986, 903, 834, 736, 1408])
  })

  it('add up to the whole vocabulary, with no word in two decks', () => {
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(EXPECTED_VOCAB_COUNT)
    const all = BUILT_IN_DECKS.flatMap((deck) => getDeckWordIds(deck, vocab))
    expect(new Set(all).size).toBe(EXPECTED_VOCAB_COUNT)
  })
})
