// Same approach as loadVocab: `?url` gives the URL of a separately emitted
// asset, which we fetch at runtime instead of bundling the JSON into the JS.
import translationsUrl from '../../data/translations.th.json?url'
import { loadLocalPacks, localPackUrls } from '../packs/loadPacks.ts'
import { fetchJson } from '../resource/fetchJson.ts'
import { createMemoizedLoader } from '../resource/memoizedLoader.ts'
import {
  createLoadedTranslations,
  validateTranslations,
  type LoadedTranslations,
} from './validateTranslations.ts'

export interface LoadTranslationsOptions {
  fetchFn?: typeof fetch
  url?: string
  /** The local packs to add. By default those built into the app, unless `url` is given. */
  packUrls?: readonly string[]
}

const loader = createMemoizedLoader<LoadedTranslations, LoadTranslationsOptions>(
  async (options) => {
    const base = validateTranslations(
      await fetchJson(options?.url ?? translationsUrl, 'translations file', options?.fetchFn),
    )
    const urls = options?.packUrls ?? (options?.url === undefined ? localPackUrls : [])
    if (urls.length === 0) return base
    const { packs } = await loadLocalPacks({
      urls,
      ...(options?.fetchFn === undefined ? {} : { fetchFn: options.fetchFn }),
    })
    // A pack's Thai never replaces the app's own.
    const map = { ...base.map }
    for (const pack of packs) {
      for (const [wordId, entry] of Object.entries(pack.translations)) {
        if (!Object.hasOwn(map, wordId)) map[wordId] = entry
      }
    }
    return createLoadedTranslations(map)
  },
)

/**
 * Fetch and validate the Thai translations, plus those of any local data
 * packs. The first call does the work; later calls share its result. A failed
 * load is not remembered.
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
