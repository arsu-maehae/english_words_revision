/** Reading everything out into a backup, and putting a backup back. */
import { makeBackup, type Backup } from '../lib/backup/format.ts'
import { db } from './db.ts'
import { ensure as ensureSettings, update as updateSettings } from './settingsRepo.ts'

/** The schema version of the database as it is open now. */
export const schemaVersion = () => db.verno

/**
 * A snapshot of every table, taken in one transaction, with this export noted
 * as the last backup (so the snapshot itself says so too).
 */
export function exportBackup(now: number): Promise<Backup> {
  return db.transaction('rw', db.tables, async () => {
    await updateSettings({ lastBackupAt: now })
    return makeBackup(
      {
        cards: await db.cards.toArray(),
        reviewLogs: await db.reviewLogs.toArray(),
        customDecks: await db.customDecks.toArray(),
        settings: await db.settings.toArray(),
        wordEdits: await db.wordEdits.toArray(),
        ignoredWords: await db.ignoredWords.toArray(),
      },
      now,
      db.verno,
    )
  })
}

/**
 * Replace everything with the backup's rows, in one transaction: if any row is
 * refused, nothing changes. Review logs keep their ids, and IndexedDB carries
 * on numbering after the highest one.
 */
export function restoreBackup({ data }: Backup): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear()
    await db.cards.bulkAdd(data.cards)
    await db.reviewLogs.bulkAdd(data.reviewLogs)
    await db.customDecks.bulkAdd(data.customDecks)
    await db.settings.bulkAdd(data.settings)
    await db.wordEdits.bulkAdd(data.wordEdits)
    await db.ignoredWords.bulkAdd(data.ignoredWords)
    await ensureSettings()
  })
}
