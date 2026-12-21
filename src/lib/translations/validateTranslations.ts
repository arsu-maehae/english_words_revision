import type { TranslationEntry, TranslationMap } from '../../types/translation.ts'
import { ResourceLoadError } from '../resource/fetchJson.ts'

/** The translations file failed validation. */
export class TranslationsLoadError extends ResourceLoadError {
  override name = 'TranslationsLoadError'
}

/** The translations plus a lookup that tolerates missing words. */
export interface LoadedTranslations {
  map: TranslationMap
  getTranslation: (wordId: string) => TranslationEntry | undefined
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isOptionalString = (value: unknown) => value === undefined || typeof value === 'string'

/** The translation for `wordId`, or undefined. Missing translations are normal. */
export function getTranslation(map: TranslationMap, wordId: string): TranslationEntry | undefined {
  return Object.hasOwn(map, wordId) ? map[wordId] : undefined
}

export function createLoadedTranslations(map: TranslationMap): LoadedTranslations {
  return { map, getTranslation: (wordId) => getTranslation(map, wordId) }
}

/**
 * Check the shape of the parsed translations file: an object of word id ->
 * { thai: non-empty string, exampleEn?, exampleTh?: string, verified: boolean }.
 * It does not require every word to be present: translations arrive in batches.
 */
export function validateTranslations(json: unknown): LoadedTranslations {
  if (!isRecord(json)) throw new TranslationsLoadError('Translations data is not an object')
  for (const [wordId, entry] of Object.entries(json)) {
    if (!isRecord(entry))
      throw new TranslationsLoadError(`Translation "${wordId}" is not an object`)
    if (typeof entry.thai !== 'string' || entry.thai === '') {
      throw new TranslationsLoadError(`Translation "${wordId}" has no "thai" string`)
    }
    if (![entry.exampleEn, entry.exampleTh, entry.exampleMark].every(isOptionalString)) {
      throw new TranslationsLoadError(`Translation "${wordId}" has a non-string example`)
    }
    if (typeof entry.verified !== 'boolean') {
      throw new TranslationsLoadError(`Translation "${wordId}" has no "verified" boolean`)
    }
  }
  return createLoadedTranslations(json as TranslationMap)
}
