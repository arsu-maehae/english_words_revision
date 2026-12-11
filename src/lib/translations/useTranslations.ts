import { useResource } from '../resource/useResource.ts'
import { loadTranslations, peekTranslations } from './loadTranslations.ts'
import type { LoadedTranslations } from './validateTranslations.ts'

const load = () => loadTranslations()

/**
 * Load the translations and expose loading / error / ready states, plus
 * `retry`. When ready, `data.getTranslation(wordId)` returns undefined for
 * words that have no translation yet.
 */
export function useTranslations() {
  return useResource<LoadedTranslations>(load, peekTranslations)
}
