// @vitest-environment node
import rawTranslations from '../../data/translations.th.json?raw'
import rawVocab from '../../data/vocab.json?raw'
import type { TranslationMap } from '../../types/translation.ts'
import { EXPECTED_VOCAB_COUNT } from '../vocab/constants.ts'
import { validateVocab } from '../vocab/validateVocab.ts'
import { buildSearchIndex, searchWords } from './search.ts'

/** Against the real, committed vocabulary and translations. */
describe('search speed over all words', () => {
  const vocab = validateVocab(JSON.parse(rawVocab), EXPECTED_VOCAB_COUNT)
  const translations = JSON.parse(rawTranslations) as TranslationMap
  const thaiOf = (id: string) => translations[id]?.thai

  it('indexes 5,921 words and answers each search quickly', () => {
    const start = performance.now()
    const index = buildSearchIndex(vocab.entries)
    const buildMs = performance.now() - start
    expect(index).toHaveLength(EXPECTED_VOCAB_COUNT)

    const queries = ['a', 'tear', 'ing', 'น้ำ', 'การ', 'zzzz', 'photograph', 'e']
    let worst = 0
    for (const query of queries) {
      const from = performance.now()
      searchWords(index, query, thaiOf)
      worst = Math.max(worst, performance.now() - from)
    }
    console.info(
      `search index built in ${buildMs.toFixed(1)} ms; slowest search ${worst.toFixed(1)} ms`,
    )
    // The target is ~50 ms. The budget is far looser so a busy CI machine can't fail it.
    expect(worst).toBeLessThan(250)
    expect(buildMs).toBeLessThan(1000)
  })
})
