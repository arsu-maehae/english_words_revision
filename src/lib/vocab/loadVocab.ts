// `?url` makes Vite emit vocab.json as a separate asset and give us its URL.
// We fetch it at runtime instead of `import`ing the JSON: a 5,921-entry
// literal would be bundled into the JS and slow down type-checking.
import vocabUrl from '../../data/vocab.json?url'
import { fetchJson } from '../resource/fetchJson.ts'
import { createMemoizedLoader } from '../resource/memoizedLoader.ts'
import { EXPECTED_VOCAB_COUNT } from './constants.ts'
import { validateVocab, type LoadedVocab } from './validateVocab.ts'

export interface LoadVocabOptions {
  fetchFn?: typeof fetch
  url?: string
  expectedCount?: number
}

const loader = createMemoizedLoader<LoadedVocab, LoadVocabOptions>(async (options) => {
  const json = await fetchJson(options?.url ?? vocabUrl, 'vocabulary file', options?.fetchFn)
  return validateVocab(json, options?.expectedCount ?? EXPECTED_VOCAB_COUNT)
})

/**
 * Fetch, validate and index the vocabulary. The first call does the work;
 * later calls share its result. A failed load is not remembered, so calling
 * again retries. `options` only matter for the call that starts the load.
 */
export const loadVocab = (options: LoadVocabOptions = {}): Promise<LoadedVocab> =>
  loader.load(options)

/** The vocabulary if it has already loaded, otherwise undefined. */
export const peekVocab = loader.peek

/** Forget the cached vocabulary. For tests. */
export const resetVocabCache = loader.reset
