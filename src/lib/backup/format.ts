/** The backup file: everything the user has stored, as one JSON document. */
import type { StoredCard } from '../../types/card.ts'
import type { CustomDeck } from '../../types/deck.ts'
import type { IgnoredWord } from '../../types/ignored.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import type { StoredSettings } from '../../types/settings.ts'
import type { WordEdit } from '../../types/translation.ts'

export const BACKUP_FORMAT = 'vocab-srs-backup'
/** The version of the file layout. Raise it when the layout changes. */
export const BACKUP_VERSION = 1

/** The rows of every table. A new table must be added here and to the validator. */
export interface BackupData {
  cards: StoredCard[]
  reviewLogs: ReviewLogEntry[]
  customDecks: CustomDeck[]
  settings: StoredSettings[]
  wordEdits: WordEdit[]
  ignoredWords: IgnoredWord[]
}

export type BackupTable = keyof BackupData

export const BACKUP_TABLES: readonly BackupTable[] = [
  'cards',
  'reviewLogs',
  'customDecks',
  'settings',
  'wordEdits',
  'ignoredWords',
]

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: number
  /** The database schema version the rows came from. */
  schemaVersion: number
  /** ISO 8601. */
  exportedAt: string
  counts: Record<BackupTable, number>
  data: BackupData
}

export function makeBackup(data: BackupData, now: number, schemaVersion: number): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion,
    exportedAt: new Date(now).toISOString(),
    counts: Object.fromEntries(
      BACKUP_TABLES.map((table) => [table, data[table].length]),
    ) as Backup['counts'],
    data,
  }
}

/** vocab-srs-backup-YYYY-MM-DD.json, by the local date. */
export function backupFileName(now: number): string {
  const date = new Date(now)
  const two = (n: number) => String(n).padStart(2, '0')
  const day = `${String(date.getFullYear())}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
  return `vocab-srs-backup-${day}.json`
}

/** Cards for words this vocabulary doesn't have. They are kept, and reported. */
export function countUnknownCards(
  cards: readonly Pick<StoredCard, 'wordId'>[],
  known: ReadonlyMap<string, unknown>,
): number {
  return cards.filter((card) => !known.has(card.wordId)).length
}
