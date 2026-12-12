// Same approach as loadVocab: `?url` gives the URL of a separately emitted
// asset, which we fetch at runtime instead of bundling the JSON into the JS.
import translationsUrl from '../../data/translations.th.json?url'
import { fetchJson } from '../resource/fetchJson.ts'
import { createMemoizedLoader } from '../resource/memoizedLoader.ts'
import { validateTranslations, type LoadedTranslations } from './validateTranslations.ts'

export interface LoadTranslationsOptions {
  fetchFn?: typeof fetch
  url?: string
}

const loader = createMemoizedLoader<LoadedTranslations, LoadTranslationsOptions>(async (options) =>
  validateTranslations(
    await fetchJson(options?.url ?? translationsUrl, 'translations file', options?.fetchFn),
  ),
)

/**
 * Fetch and validate the Thai translations. The first call does the work;
 * later calls share its result. A failed load is not remembered.
 */
export const loadTranslations = (
  options: LoadTranslationsOptions = {},
): Promise<LoadedTranslations> => loader.load(options)

/** Be told each time the translations are loaded. */
export const onTranslationsLoaded = loader.subscribe

/** The translations if already loaded, otherwise undefined. */
export const peekTranslations = loader.peek

/** Forget the cached translations. For tests. */
export const resetTranslationsCache = loader.reset
