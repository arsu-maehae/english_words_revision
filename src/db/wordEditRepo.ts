import { isRedundantEdit } from '../lib/translations/redundantEdits.ts'
import type { TranslationEntry, WordEdit } from '../types/translation.ts'
import { db } from './db.ts'
import { bury, metaTables, recordWritten, stampFor } from './syncMeta.ts'

const tables = () => [db.wordEdits, ...metaTables()]

export function get(wordId: string): Promise<WordEdit | undefined> {
  return db.wordEdits.get(wordId)
}

/** Insert or replace the edit for `edit.wordId`. */
export function put(edit: WordEdit): Promise<void> {
  return db.transaction('rw', tables(), async () => {
    const previous = await db.wordEdits.get(edit.wordId)
    const updatedAt = await stampFor('wordEdit', edit.wordId, previous?.updatedAt, edit.updatedAt)
    await db.wordEdits.put({ ...edit, updatedAt })
    await recordWritten('wordEdit', [edit.wordId])
  })
}

/** Forget the edit for a word, going back to the shipped translation. */
export function remove(wordId: string): Promise<void> {
  return db.transaction('rw', tables(), async () => {
    const edit = await db.wordEdits.get(wordId)
    if (edit === undefined) return
    await db.wordEdits.delete(wordId)
    await bury('wordEdit', [{ key: wordId, previous: edit.updatedAt }], Date.now())
  })
}

/**
 * Delete the edits that no longer change anything (see isRedundantEdit). Reads
 * and deletes in one transaction, so an edit saved meanwhile is not lost.
 * Returns how many were deleted.
 *
 * This is each device tidying up for itself, not a deletion to pass on: another
 * device may still run an older build that needs the edit. An edit that has not
 * been uploaded yet is left until it has.
 */
export function removeRedundant(
  shipped: (wordId: string) => TranslationEntry | undefined,
): Promise<number> {
  return db.transaction('rw', db.wordEdits, db.outbox, async () => {
    const redundant = (await db.wordEdits.toArray())
      .filter((edit) => isRedundantEdit(edit, shipped(edit.wordId)))
      .map((edit) => edit.wordId)
    const pending = await db.outbox.bulkGet(
      redundant.map((wordId): ['wordEdit', string] => ['wordEdit', wordId]),
    )
    const gone = redundant.filter((_, i) => pending[i] === undefined)
    await db.wordEdits.bulkDelete(gone)
    return gone.length
  })
}

export function getAll(): Promise<WordEdit[]> {
  return db.wordEdits.toArray()
}
