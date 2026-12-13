/** Reading everything out into a backup, and putting a backup back. */
import { makeBackup, type Backup, type BackupData } from '../lib/backup/format.ts'
import { cardStamp, deckStamp, ignoredStamp, settingsStamp, syncIdOf } from '../lib/sync/stamp.ts'
import { db } from './db.ts'
import { ensure as ensureSettings, update as updateSettings } from './settingsRepo.ts'
import { isSignedIn } from './syncStateRepo.ts'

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

/** Rows from a backup made before schema version 4 lack the sync fields. */
export function withSyncFields(data: BackupData): BackupData {
  return {
    cards: data.cards.map((card) => ({ ...card, updatedAt: cardStamp(card) })),
    reviewLogs: data.reviewLogs.map((log) => ({ ...log, syncId: log.syncId ?? syncIdOf(log) })),
    customDecks: data.customDecks.map((deck) => ({ ...deck, updatedAt: deckStamp(deck) })),
    settings: data.settings.map((row) => {
      const updatedAt = settingsStamp(row)
      return updatedAt === undefined ? row : { ...row, updatedAt }
    }),
    wordEdits: data.wordEdits,
    ignoredWords: data.ignoredWords.map((row) => ({ ...row, updatedAt: ignoredStamp(row) })),
  }
}

export type RestoreResult = 'replaced' | 'merged'

/**
 * Restore a backup, in one transaction: if any row is refused, nothing changes.
 *
 * Signed out, it REPLACES everything. Review logs keep their ids, and IndexedDB
 * carries on numbering after the highest one. The sync bookkeeping is emptied,
 * which unlinks the device: signing in again merges with the account.
 *
 * Signed in, it MERGES with what is here, so that nothing in the account is lost.
 */
export async function restoreBackup(backup: Backup): Promise<RestoreResult> {
  const data = withSyncFields(backup.data)
  if (await isSignedIn()) {
    // Loaded only here: most people never sync.
    const { mergeBackup } = await import('./syncRepo.ts')
    await mergeBackup(data, Date.now())
    return 'merged'
  }
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear()
    await db.cards.bulkAdd(data.cards)
    await db.reviewLogs.bulkAdd(data.reviewLogs)
    await db.customDecks.bulkAdd(data.customDecks)
    await db.settings.bulkAdd(data.settings)
    await db.wordEdits.bulkAdd(data.wordEdits)
    await db.ignoredWords.bulkAdd(data.ignoredWords)
    await ensureSettings()
  })
  return 'replaced'
}
