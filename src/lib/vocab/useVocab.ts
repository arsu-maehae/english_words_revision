import { useResource } from '../resource/useResource.ts'
import { loadVocab, peekVocab } from './loadVocab.ts'
import type { LoadedVocab } from './validateVocab.ts'

export type { ResourceState as VocabState } from '../resource/useResource.ts'

/** `loadVocab` without options, with a stable identity for the hook. */
const load = () => loadVocab()

/**
 * Load the vocabulary and expose loading / error / ready states, plus `retry`.
 * Loading is memoized, so any number of components can call this and the file
 * is still fetched once.
 */
export function useVocab() {
  return useResource<LoadedVocab>(load, peekVocab)
}
