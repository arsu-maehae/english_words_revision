import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie'
import { cardStamp, deckStamp, ignoredStamp, settingsStamp, syncIdOf } from '../lib/sync/stamp.ts'
import type { StoredCard } from '../types/card.ts'
import type { CustomDeck } from '../types/deck.ts'
import type { IgnoredWord } from '../types/ignored.ts'
import type { ReviewLogEntry } from '../types/review.ts'
import type { StoredSettings } from '../types/settings.ts'
import type { OutboxEntry, SyncKind, SyncState, Tombstone } from '../types/sync.ts'
import type { WordEdit } from '../types/translation.ts'

export const DB_NAME = 'vocab-srs'

/**
 * The database holds ONLY user data. Vocabulary is static reference data
 * loaded from src/data/vocab.json and is never copied in here.
 */
export type VocabSrsDb = Dexie & {
  cards: EntityTable<StoredCard, 'id'>
  reviewLogs: EntityTable<ReviewLogEntry, 'id'>
  customDecks: EntityTable<CustomDeck, 'id'>
  settings: EntityTable<StoredSettings, 'key'>
  wordEdits: EntityTable<WordEdit, 'wordId'>
  ignoredWords: EntityTable<IgnoredWord, 'wordId'>
  // Sync bookkeeping, not user data: never in a backup.
  outbox: Table<OutboxEntry, [SyncKind, string]>
  tombstones: Table<Tombstone, [SyncKind, string]>
  syncState: EntityTable<SyncState, 'key'>
}

/** Index definitions for schema version 1. */
export const SCHEMA_V1 = {
  cards: 'id, wordId, due, state, [direction+due]',
  reviewLogs: '++id, cardId, reviewedAt',
  customDecks: 'id, createdAt',
  settings: 'key',
  wordEdits: 'wordId',
} as const

/**
 * Schema version 2: reviewLogs gains the compound index [cardId+reviewedAt], so
 * one card's history can be read in time order (and its latest review found)
 * without scanning. Only the changed table is listed; Dexie carries the rest
 * over. No rows change shape, so there is no upgrade function.
 */
export const SCHEMA_V2 = {
  reviewLogs: '++id, cardId, reviewedAt, [cardId+reviewedAt]',
} as const

/**
 * Schema version 3: a new table for words the user doesn't want to study. The
 * other tables are untouched, and there is nothing to upgrade.
 */
export const SCHEMA_V3 = {
  ignoredWords: 'wordId',
} as const

/**
 * Schema version 4: sync. Every synced row gets `updatedAt`, review logs get the
 * device-independent `syncId` (indexed), and three bookkeeping tables are added:
 * what to upload (`outbox`), what was deleted (`tombstones`) and where this
 * device is up to (`syncState`).
 */
export const SCHEMA_V4 = {
  reviewLogs: '++id, cardId, reviewedAt, [cardId+reviewedAt], syncId',
  outbox: '[kind+key]',
  tombstones: '[kind+key]',
  syncState: 'key',
} as const

/** Fill in the v4 fields on the rows that are already there. */
async function upgradeToV4(tx: Transaction): Promise<void> {
  await tx
    .table<StoredCard>('cards')
    .toCollection()
    .modify((card) => {
      card.updatedAt = cardStamp(card)
    })
  await tx
    .table<ReviewLogEntry>('reviewLogs')
    .toCollection()
    .modify((log) => {
      log.syncId = syncIdOf(log)
    })
  await tx
    .table<CustomDeck>('customDecks')
    .toCollection()
    .modify((deck) => {
      deck.updatedAt = deckStamp(deck)
    })
  await tx
    .table<IgnoredWord>('ignoredWords')
    .toCollection()
    .modify((row) => {
      row.updatedAt = ignoredStamp(row)
    })
  await tx
    .table<StoredSettings>('settings')
    .toCollection()
    .modify((row) => {
      const updatedAt = settingsStamp(row)
      if (updatedAt !== undefined) row.updatedAt = updatedAt
    })
}

/** Build a database instance. Tests and future migrations can use other names. */
export function createDatabase(name: string = DB_NAME): VocabSrsDb {
  const database = new Dexie(name) as VocabSrsDb
  database.version(1).stores(SCHEMA_V1)
  database.version(2).stores(SCHEMA_V2)
  database.version(3).stores(SCHEMA_V3)
  database.version(4).stores(SCHEMA_V4).upgrade(upgradeToV4)
  return database
}

/** The app's database. Opened by initDatabase() at startup. */
export const db = createDatabase()
