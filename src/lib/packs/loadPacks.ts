// Optional local data packs. `import.meta.glob` finds the pack files that exist
// when the app is built, and finds none in a checkout that has none: that is
// the normal state, and the app is then exactly the Oxford app. The files are
// emitted as separate assets (`?url`) and fetched at runtime, like vocab.json.
import { fetchJson } from '../resource/fetchJson.ts'
import { createMemoizedLoader } from '../resource/memoizedLoader.ts'
import type { LocalPack } from './types.ts'
import { validatePack } from './validatePack.ts'

const found = import.meta.glob<string>('../../data/local/*/pack.json', {
  query: '?url',
  import: 'default',
  eager: true,
})

/**
 * Pack file paths in the order of their pack ids (the folder names), so that
 * "ielts" comes before "ielts-reading": sorting whole paths would put "-" before "/".
 */
export const sortPackPaths = (paths: readonly string[]): string[] => {
  const folder = (path: string) => path.split('/').at(-2) ?? path
  return [...paths].sort((a, b) => {
    const [x, y] = [folder(a), folder(b)]
    return x < y ? -1 : x > y ? 1 : 0
  })
}

/** The URLs of the packs built into this copy of the app, in a fixed order. */
export const localPackUrls: readonly string[] = sortPackPaths(Object.keys(found))
  .map((path) => found[path] ?? '')
  .filter((url) => url !== '')

export interface LoadPacksOptions {
  fetchFn?: typeof fetch
  urls?: readonly string[]
}

export interface LoadedPacks {
  packs: LocalPack[]
  /** Packs that could not be used. They never stop the app: it works without them. */
  failed: { url: string; reason: string }[]
}

const loader = createMemoizedLoader<LoadedPacks, LoadPacksOptions>(async (options) => {
  const result: LoadedPacks = { packs: [], failed: [] }
  const seen = new Set<string>()
  for (const url of options?.urls ?? localPackUrls) {
    try {
      const pack = validatePack(await fetchJson(url, 'local data pack', options?.fetchFn))
      if (seen.has(pack.id)) throw new Error(`a second pack has the id "${pack.id}"`)
      seen.add(pack.id)
      result.packs.push(pack)
    } catch (error) {
      result.failed.push({
        url,
        reason: error instanceof Error ? error.message : 'unknown problem',
      })
    }
  }
  return result
})

/**
 * Load every local pack, once. A pack that fails to download or validate is
 * left out and reported in `failed`; the others are still loaded.
 */
export const loadLocalPacks = (options: LoadPacksOptions = {}): Promise<LoadedPacks> =>
  loader.load(options)

/** Forget what was loaded. For tests. */
export const resetPacksCache = loader.reset
