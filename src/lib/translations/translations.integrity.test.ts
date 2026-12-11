import rawTranslations from '../../data/translations.th.json?raw'
import rawVocab from '../../data/vocab.json?raw'
import { EXPECTED_VOCAB_COUNT } from '../vocab/constants.ts'
import { validateVocab } from '../vocab/validateVocab.ts'
import { validateTranslations } from './validateTranslations.ts'

/**
 * Reads the real, committed files. Guards against a hand-edited or stale
 * translations.th.json: it must pass the same validation the app runs, only
 * refer to words that exist, and never ship an entry as human-verified by
 * accident.
 */
describe('committed src/data/translations.th.json', () => {
  const vocab = validateVocab(JSON.parse(rawVocab), EXPECTED_VOCAB_COUNT)
  const translations = validateTranslations(JSON.parse(rawTranslations))

  it('passes the runtime validation', () => {
    expect(Object.keys(translations.map).length).toBeGreaterThan(0)
  })

  it('only has translations for words that exist in vocab.json', () => {
    const unknown = Object.keys(translations.map).filter((id) => !vocab.byId.has(id))
    expect(unknown).toEqual([])
  })

  it('has Thai text in every thai field, and nothing marked verified yet', () => {
    for (const entry of Object.values(translations.map)) {
      expect(entry.thai).toMatch(/[฀-๿]/)
      expect(entry.verified).toBe(false)
    }
  })
})
