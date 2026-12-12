import type { IgnoredWord } from '../types/ignored.ts'
import { db } from './db.ts'

export function getAll(): Promise<IgnoredWord[]> {
  return db.ignoredWords.toArray()
}

/**
 * Stop studying these words. A word already ignored keeps its first date.
 * Returns how many were newly ignored.
 */
export function ignore(wordIds: readonly string[], now: number = Date.now()): Promise<number> {
  return db.transaction('rw', db.ignoredWords, async () => {
    const ids = [...new Set(wordIds)]
    const existing = await db.ignoredWords.bulkGet(ids)
    const rows = ids
      .filter((_, i) => existing[i] === undefined)
      .map((wordId) => ({ wordId, ignoredAt: now }))
    await db.ignoredWords.bulkAdd(rows)
    return rows.length
  })
}

/** Study these words again, with the progress they had. Returns how many were ignored. */
export function unignore(wordIds: readonly string[]): Promise<number> {
  return db.transaction('rw', db.ignoredWords, async () => {
    const ids = [...new Set(wordIds)]
    const existing = await db.ignoredWords.bulkGet(ids)
    await db.ignoredWords.bulkDelete(ids)
    return existing.filter((row) => row !== undefined).length
  })
}
