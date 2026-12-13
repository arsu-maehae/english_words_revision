/** How a stored row becomes a sync record, and back. Pure. */
import { isValidRow } from '../backup/validateBackup.ts'
import type { BackupTable } from '../backup/format.ts'
import type { StoredCard } from '../../types/card.ts'
import type { CustomDeck } from '../../types/deck.ts'
import type { IgnoredWord } from '../../types/ignored.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import { SETTINGS_KEY, SYNCED_SETTINGS, type StoredSettings } from '../../types/settings.ts'
import { SYNC_KINDS, type SyncKind, type SyncRecord } from '../../types/sync.ts'
import type { WordEdit } from '../../types/translation.ts'
import { isResetScope } from './scopes.ts'
import { cardStamp, deckStamp, ignoredStamp, logStamp, syncIdOf } from './stamp.ts'

/** Every kind that is a row of a table. A `reset` is not. */
export type RowKind = Exclude<SyncKind, 'reset'>

export interface Rows {
  card: StoredCard
  reviewLog: ReviewLogEntry
  customDeck: CustomDeck
  wordEdit: WordEdit
  ignoredWord: IgnoredWord
  settings: StoredSettings
}

/** The backup table each kind lives in (also the Dexie table name). */
export const TABLE_OF = {
  card: 'cards',
  reviewLog: 'reviewLogs',
  customDeck: 'customDecks',
  wordEdit: 'wordEdits',
  ignoredWord: 'ignoredWords',
  settings: 'settings',
} as const satisfies Record<RowKind, BackupTable>

export const ROW_KINDS = Object.keys(TABLE_OF) as RowKind[]

type Fields = Record<string, unknown>

/** What identifies a row across devices. */
export function keyOf<K extends RowKind>(kind: K, row: Rows[K]): string {
  const any = row as Fields
  switch (kind) {
    case 'card':
    case 'customDeck':
      return String(any.id)
    case 'reviewLog':
      return (row as ReviewLogEntry).syncId ?? syncIdOf(row as ReviewLogEntry)
    case 'wordEdit':
    case 'ignoredWord':
      return String(any.wordId)
    default:
      return SETTINGS_KEY
  }
}

/** When a row was last written. Undefined only for settings never changed. */
export function stampOf<K extends RowKind>(kind: K, row: Rows[K]): number | undefined {
  switch (kind) {
    case 'card':
      return cardStamp(row as StoredCard)
    case 'reviewLog':
      return logStamp(row as ReviewLogEntry)
    case 'customDeck':
      return deckStamp(row as CustomDeck)
    case 'ignoredWord':
      return ignoredStamp(row as IgnoredWord)
    default:
      return (row as WordEdit | StoredSettings).updatedAt
  }
}

const without = (row: object, ...names: string[]): Fields =>
  Object.fromEntries(
    Object.entries(row).filter(([name, value]) => !names.includes(name) && value !== undefined),
  )

const syncedSettings = (row: Fields): Fields =>
  Object.fromEntries(
    SYNCED_SETTINGS.filter((field) => row[field] !== undefined).map((field) => [field, row[field]]),
  )

/**
 * A row as a record, or undefined if there is nothing to share (settings that
 * were never changed). Device-local settings are never part of it, and neither
 * is a log's `id`, which each device numbers for itself.
 */
export function toRecord<K extends RowKind>(kind: K, row: Rows[K]): SyncRecord | undefined {
  const updatedAt = stampOf(kind, row)
  if (updatedAt === undefined) return undefined
  const data =
    kind === 'settings'
      ? syncedSettings(row as Fields)
      : kind === 'reviewLog'
        ? without(row, 'id', 'syncId', 'updatedAt')
        : without(row, 'updatedAt')
  return { kind, key: keyOf(kind, row), updatedAt, deleted: false, data }
}

export function deletedRecord(kind: SyncKind, key: string, deletedAt: number): SyncRecord {
  return { kind, key, updatedAt: deletedAt, deleted: true, data: {} }
}

/** The row a live record stands for. A log comes without its `id`. */
export function toRow(record: SyncRecord & { kind: RowKind }): Fields {
  const { kind, key, updatedAt, data } = record
  if (kind === 'settings') return { ...syncedSettings(data), key: SETTINGS_KEY, updatedAt }
  if (kind === 'reviewLog') {
    return {
      ...without(data, 'id'),
      syncId: key,
      // Only a log brought back after a deletion is newer than its review.
      ...(updatedAt === data.reviewedAt ? {} : { updatedAt }),
    }
  }
  return { ...data, updatedAt }
}

/**
 * Whether a record from the server may be applied. What the server holds was
 * written by this user, possibly by another version of the app, so it is checked
 * as a backup file would be.
 */
export function isValidRecord(record: SyncRecord): boolean {
  const { kind, key, updatedAt, deleted } = record
  // It came over the network, so nothing about its shape is taken on trust.
  const data: unknown = record.data
  if (!SYNC_KINDS.includes(kind) || typeof key !== 'string' || key === '') return false
  if (!Number.isFinite(updatedAt) || typeof deleted !== 'boolean') return false
  if (kind === 'reset') return deleted && isResetScope(key)
  // Settings are reset by writing the defaults, never deleted.
  if (deleted) return kind !== 'settings'
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false

  const row = toRow({ ...record, kind })
  if (kind === 'settings') return key === SETTINGS_KEY && isValidRow('settings', row)
  if (kind === 'reviewLog') {
    return (
      isValidRow('reviewLogs', { ...row, id: 1 }) &&
      key === syncIdOf(row as unknown as ReviewLogEntry)
    )
  }
  return isValidRow(TABLE_OF[kind], row) && key === keyOf(kind, row as unknown as Rows[typeof kind])
}
