import type { IgnoredWord } from '../types/ignored.ts'
import { db } from './db.ts'
import { bury, metaTables, recordWritten, stampsFor } from './syncMeta.ts'

const tables = () => [db.ignoredWords, ...metaTables()]

export function getAll(): Promise<IgnoredWord[]> {
  return db.ignoredWords.toArray()
}

/**
 * Stop studying these words. A word already ignored keeps its first date.
 * Returns how many were newly ignored.
 */
export function ignore(wordIds: readonly string[], now: number = Date.now()): Promise<number> {
  return db.transaction('rw', tables(), async () => {
    const ids = [...new Set(wordIds)]
    const existing = await db.ignoredWords.bulkGet(ids)
    const added = ids.filter((_, i) => existing[i] === undefined)
    const stamps = await stampsFor(
      'ignoredWord',
      added.map((key) => ({ key, previous: undefined })),
      now,
    )
    await db.ignoredWords.bulkAdd(
      added.map((wordId, i) => ({ wordId, ignoredAt: now, updatedAt: stamps[i] ?? now })),
    )
    await recordWritten('ignoredWord', added)
    return added.length
  })
}

/** Study these words again, with the progress they had. Returns how many were ignored. */
export function unignore(wordIds: readonly string[]): Promise<number> {
  return db.transaction('rw', tables(), async () => {
    const ids = [...new Set(wordIds)]
    const existing = (await db.ignoredWords.bulkGet(ids)).filter((row) => row !== undefined)
    await db.ignoredWords.bulkDelete(ids)
    await bury(
      'ignoredWord',
      existing.map((row) => ({ key: row.wordId, previous: row.updatedAt })),
      Date.now(),
    )
    return existing.length
  })
}
