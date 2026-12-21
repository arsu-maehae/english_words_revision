import type { TranslationEntry, WordEdit } from '../../types/translation.ts'
import type { LoadedTranslations } from './validateTranslations.ts'

/** What the UI shows for a word: the shipped translation with the user's edit on top. */
export interface DisplayEntry {
  thai: string
  exampleEn?: string
  exampleTh?: string
  /** The span to highlight in the shipped `exampleEn`. */
  exampleMark?: string
  verified: boolean
  /** True if a user edit supplied at least one of the fields. */
  edited: boolean
}

/**
 * Merge the shipped translation with the user's edit. A field the edit leaves
 * `undefined` keeps the shipped value; a field it sets wins.
 *
 * - `thai`: an empty edit is ignored (a card must always have an answer).
 * - `exampleEn` / `exampleTh`: an empty string removes the example.
 * - `verified`: the edit's value if it has one.
 *
 * Returns undefined when there is nothing to show: no translation and no edit,
 * or no translation and an edit that doesn't supply the Thai.
 */
export function mergeDisplayEntry(
  translation: TranslationEntry | undefined,
  edit: WordEdit | undefined,
): DisplayEntry | undefined {
  const thai = edit?.thai !== undefined && edit.thai !== '' ? edit.thai : translation?.thai
  if (thai === undefined) return undefined

  const exampleEn = edit?.exampleEn ?? translation?.exampleEn
  const exampleTh = edit?.exampleTh ?? translation?.exampleTh
  // The span belongs to the shipped sentence, not to one the user wrote.
  const exampleMark = exampleEn === translation?.exampleEn ? translation?.exampleMark : undefined
  return {
    thai,
    ...(exampleEn === undefined || exampleEn === '' ? {} : { exampleEn }),
    ...(exampleTh === undefined || exampleTh === '' ? {} : { exampleTh }),
    ...(exampleMark === undefined ? {} : { exampleMark }),
    verified: edit?.verified ?? translation?.verified ?? false,
    edited: edit !== undefined,
  }
}

export interface DisplaySources {
  translations: Pick<LoadedTranslations, 'getTranslation'>
  /** The user's edits, keyed by word id. */
  edits: ReadonlyMap<string, WordEdit>
}

/** The entry to display for `wordId`, or undefined if it has no translation yet. */
export function getDisplayEntry(wordId: string, sources: DisplaySources): DisplayEntry | undefined {
  return mergeDisplayEntry(sources.translations.getTranslation(wordId), sources.edits.get(wordId))
}

/** The display entry of every word that has one, keyed by word id. */
export function buildDisplayMap(
  words: readonly { id: string }[],
  sources: DisplaySources,
): Map<string, DisplayEntry> {
  const map = new Map<string, DisplayEntry>()
  for (const { id } of words) {
    const entry = getDisplayEntry(id, sources)
    if (entry !== undefined) map.set(id, entry)
  }
  return map
}
