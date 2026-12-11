import Dexie, { type EntityTable } from 'dexie'
import type { StoredCard } from '../types/card.ts'
import type { CustomDeck } from '../types/deck.ts'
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
}

/** Index definitions for schema version 1. */
export const SCHEMA_V1 = {
  cards: 'id, wordId, due, state, [direction+due]',
  reviewLogs: '++id, cardId, reviewedAt',
  customDecks: 'id, createdAt',
  settings: 'key',
  wordEdits: 'wordId',
} as const

/** Build a database instance. Tests and future migrations can use other names. */
export function createDatabase(name: string = DB_NAME): VocabSrsDb {
  const database = new Dexie(name) as VocabSrsDb
  database.version(1).stores(SCHEMA_V1)
  return database
}

/** The app's database. Opened by initDatabase() at startup. */
export const db = createDatabase()
