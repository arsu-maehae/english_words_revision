import type { WordEdit } from '../types/translation.ts'
import { db } from './db.ts'

export function get(wordId: string): Promise<WordEdit | undefined> {
  return db.wordEdits.get(wordId)
}

/** Insert or replace the edit for `edit.wordId`. */
export async function put(edit: WordEdit): Promise<void> {
  await db.wordEdits.put(edit)
}

export function getAll(): Promise<WordEdit[]> {
  return db.wordEdits.toArray()
}
