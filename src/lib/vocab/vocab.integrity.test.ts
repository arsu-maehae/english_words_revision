// `?raw` gives the file as a string, so the JSON is never typed as a 5,921-entry literal.
import rawVocab from '../../data/vocab.json?raw'
import { EXPECTED_VOCAB_COUNT } from './constants.ts'
import { validateVocab } from './validateVocab.ts'

/**
 * The only test that reads the real, committed vocab.json. It keeps
 * EXPECTED_VOCAB_COUNT honest and proves the shipped data passes the same
 * validation the app runs at startup.
 */
describe('committed src/data/vocab.json', () => {
  const json: unknown = JSON.parse(rawVocab)

  it('has EXPECTED_VOCAB_COUNT entries', () => {
    expect(Array.isArray(json) && json.length).toBe(EXPECTED_VOCAB_COUNT)
  })

  it('passes runtime validation, with unique ids', () => {
    expect(validateVocab(json, EXPECTED_VOCAB_COUNT).byId.size).toBe(EXPECTED_VOCAB_COUNT)
  })
})
