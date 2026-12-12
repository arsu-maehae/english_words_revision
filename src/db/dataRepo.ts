/** Actions on everything the user has stored. */
import { db } from './db.ts'
import { ensure as ensureSettings } from './settingsRepo.ts'

export interface DataCounts {
  cards: number
  reviewLogs: number
  customDecks: number
  wordEdits: number
  ignoredWords: number
}

export async function countData(): Promise<DataCounts> {
  const [cards, reviewLogs, customDecks, wordEdits, ignoredWords] = await Promise.all([
    db.cards.count(),
    db.reviewLogs.count(),
    db.customDecks.count(),
    db.wordEdits.count(),
    db.ignoredWords.count(),
  ])
  return { cards, reviewLogs, customDecks, wordEdits, ignoredWords }
}

/** Forget what has been studied. Decks, edits, ignored words and settings stay. */
export function resetProgress(): Promise<void> {
  return db.transaction('rw', db.cards, db.reviewLogs, async () => {
    await db.cards.clear()
    await db.reviewLogs.clear()
  })
}

/** Empty every table and start the settings again, as on a first launch. */
export function deleteAllData(): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear()
    await ensureSettings()
  })
}
