import type { WordEdit } from '../types/translation.ts'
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

export function getAll(): Promise<WordEdit[]> {
  return db.wordEdits.toArray()
}
