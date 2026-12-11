// `?url` makes Vite emit vocab.json as a separate asset and give us its URL.
// We fetch it at runtime instead of `import`ing the JSON: a 5,921-entry
// literal would be bundled into the JS and slow down type-checking.
import vocabUrl from '../../data/vocab.json?url'
import { EXPECTED_VOCAB_COUNT } from './constants.ts'
import { validateVocab, VocabLoadError, type LoadedVocab } from './validateVocab.ts'

export interface LoadVocabOptions {
  fetchFn?: typeof fetch
  url?: string
  expectedCount?: number
}

let pending: Promise<LoadedVocab> | undefined
let loaded: LoadedVocab | undefined

async function fetchVocab(options: LoadVocabOptions): Promise<LoadedVocab> {
  const url = options.url ?? vocabUrl
  const fetchFn = options.fetchFn ?? ((input: string) => fetch(input))

  let response: Response
  try {
    response = await fetchFn(url)
  } catch (cause) {
    throw new VocabLoadError('Could not download the vocabulary file', { cause })
  }
  if (!response.ok) {
    throw new VocabLoadError(
      `Could not download the vocabulary file (HTTP ${String(response.status)})`,
    )
  }

  let json: unknown
  try {
    json = await response.json()
  } catch (cause) {
    throw new VocabLoadError('The vocabulary file is not valid JSON', { cause })
  }
  return validateVocab(json, options.expectedCount ?? EXPECTED_VOCAB_COUNT)
}

/**
 * Fetch, validate and index the vocabulary. The first call does the work;
 * later calls share its result. A failed load is not remembered, so calling
 * again retries. `options` only matter for the call that starts the load.
 */
export function loadVocab(options: LoadVocabOptions = {}): Promise<LoadedVocab> {
  pending ??= fetchVocab(options).then(
    (vocab) => {
      loaded = vocab
      return vocab
    },
    (error: unknown) => {
      pending = undefined
      throw error
    },
  )
  return pending
}

/** The vocabulary if it has already loaded, otherwise undefined. */
export function peekVocab(): LoadedVocab | undefined {
  return loaded
}

/** Forget the cached vocabulary. For tests. */
export function resetVocabCache(): void {
  pending = undefined
  loaded = undefined
}
