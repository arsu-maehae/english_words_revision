import Dexie, { type EntityTable } from 'dexie'
import type { StoredCard } from '../types/card.ts'
import type { CustomDeck } from '../types/deck.ts'
import type { IgnoredWord } from '../types/ignored.ts'
import type { ReviewLogEntry } from '../types/review.ts'
import type { StoredSettings } from '../types/settings.ts'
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

/** Build a database instance. Tests and future migrations can use other names. */
export function createDatabase(name: string = DB_NAME): VocabSrsDb {
  const database = new Dexie(name) as VocabSrsDb
  database.version(1).stores(SCHEMA_V1)
  database.version(2).stores(SCHEMA_V2)
  database.version(3).stores(SCHEMA_V3)
  return database
}

/** The app's database. Opened by initDatabase() at startup. */
export const db = createDatabase()
