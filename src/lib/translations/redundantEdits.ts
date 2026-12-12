import type { TranslationEntry, WordEdit } from '../../types/translation.ts'

/**
 * True if the edit changes nothing: every field it sets already has that value
 * in the shipped translation (e.g. after the edit was applied to the data and
 * the app was rebuilt). An edit for a word with no shipped translation is kept,
 * unless it sets nothing at all.
 */
export function isRedundantEdit(edit: WordEdit, shipped: TranslationEntry | undefined): boolean {
  const { thai, exampleEn, exampleTh, verified } = edit
  const setsNothing =
    (thai === undefined || thai === '') &&
    exampleEn === undefined &&
    exampleTh === undefined &&
    verified === undefined
  if (setsNothing) return true
  if (shipped === undefined) return false
  return (
    // An empty `thai` is ignored when edits are merged, so it changes nothing.
    (thai === undefined || thai === '' || thai === shipped.thai) &&
    // For examples, '' means "removed", which equals a translation without one.
    (exampleEn === undefined || exampleEn === (shipped.exampleEn ?? '')) &&
    (exampleTh === undefined || exampleTh === (shipped.exampleTh ?? '')) &&
    (verified === undefined || verified === shipped.verified)
  )
}
