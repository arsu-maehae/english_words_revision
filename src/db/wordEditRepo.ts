import { isRedundantEdit } from '../lib/translations/redundantEdits.ts'
import type { TranslationEntry, WordEdit } from '../types/translation.ts'
import { db } from './db.ts'

export function get(wordId: string): Promise<WordEdit | undefined> {
  return db.wordEdits.get(wordId)
}

/** Insert or replace the edit for `edit.wordId`. */
export async function put(edit: WordEdit): Promise<void> {
  await db.wordEdits.put(edit)
}

/** Forget the edit for a word, going back to the shipped translation. */
export function remove(wordId: string): Promise<void> {
  return db.wordEdits.delete(wordId)
}

/**
 * Delete the edits that no longer change anything (see isRedundantEdit). Reads
 * and deletes in one transaction, so an edit saved meanwhile is not lost.
 * Returns how many were deleted.
 */
export function removeRedundant(
  shipped: (wordId: string) => TranslationEntry | undefined,
): Promise<number> {
  return db.transaction('rw', db.wordEdits, async () => {
    const redundant = (await db.wordEdits.toArray())
      .filter((edit) => isRedundantEdit(edit, shipped(edit.wordId)))
      .map((edit) => edit.wordId)
    await db.wordEdits.bulkDelete(redundant)
    return redundant.length
  })
}

export function getAll(): Promise<WordEdit[]> {
  return db.wordEdits.toArray()
}
