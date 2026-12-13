/**
 * Checks a file before it may replace the user's data. Hand-written: the file
 * is small in variety, and every row is checked. Rows are returned exactly as
 * they were, extra fields included.
 */
import { DIRECTIONS } from '../../types/card.ts'
import { SETTINGS_KEY } from '../../types/settings.ts'
import { MAX_REVIEWS_RANGE, NEW_CARDS_RANGE, RETENTION_RANGE } from '../settings/validation.ts'
import {
  BACKUP_FORMAT,
  BACKUP_TABLES,
  BACKUP_VERSION,
  type Backup,
  type BackupTable,
} from './format.ts'

export type BackupProblem =
  | { kind: 'notJson' }
  | { kind: 'wrongFormat' }
  | { kind: 'newerVersion' }
  /** `where` names the first bad value, e.g. "data.cards[3].due". */
  | { kind: 'invalid'; where: string }

export type ParsedBackup = { ok: true; backup: Backup } | { ok: false; problem: BackupProblem }

type Check = (value: unknown) => boolean
type Shape = Record<string, Check>

const isString: Check = (v) => typeof v === 'string'
const isId: Check = (v) => typeof v === 'string' && v !== ''
const isNumber: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const isBoolean: Check = (v) => typeof v === 'boolean'
const isInteger =
  (min: number, max: number): Check =>
  (v) =>
    Number.isInteger(v) && (v as number) >= min && (v as number) <= max
const isOneOf =
  (...allowed: unknown[]): Check =>
  (v) =>
    allowed.includes(v)
const isArrayOf =
  (check: Check, minLength = 0): Check =>
  (v) =>
    Array.isArray(v) && v.length >= minLength && v.every(check)
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || check(v)

const count = isInteger(0, Number.MAX_SAFE_INTEGER)
const direction = isOneOf(...DIRECTIONS)
const scheduling: Shape = {
  state: isInteger(0, 3),
  due: isNumber,
  stability: isNumber,
  difficulty: isNumber,
  elapsed_days: isNumber,
  scheduled_days: isNumber,
  learning_steps: isNumber,
}

const SHAPES: Record<BackupTable, { key: string; shape: Shape }> = {
  cards: {
    key: 'id',
    shape: {
      ...scheduling,
      id: isId,
      wordId: isId,
      direction,
      reps: count,
      lapses: count,
      last_review: optional(isNumber),
      updatedAt: optional(isNumber),
    },
  },
  reviewLogs: {
    key: 'id',
    shape: {
      ...scheduling,
      id: isInteger(1, Number.MAX_SAFE_INTEGER),
      cardId: isId,
      rating: isInteger(0, 4),
      last_elapsed_days: isNumber,
      reviewedAt: isNumber,
      durationMs: optional(isNumber),
      syncId: optional(isId),
      updatedAt: optional(isNumber),
    },
  },
  customDecks: {
    key: 'id',
    shape: {
      id: isId,
      name: isString,
      description: isString,
      wordIds: isArrayOf(isString),
      createdAt: isNumber,
      updatedAt: optional(isNumber),
    },
  },
  settings: {
    key: 'key',
    shape: {
      key: isOneOf(SETTINGS_KEY),
      newCardsPerDay: optional(isInteger(NEW_CARDS_RANGE.min, NEW_CARDS_RANGE.max)),
      maxReviewsPerDay: optional(isInteger(MAX_REVIEWS_RANGE.min, MAX_REVIEWS_RANGE.max)),
      desiredRetention: optional(
        (v) =>
          isNumber(v) &&
          (v as number) >= RETENTION_RANGE.min / 100 &&
          (v as number) <= RETENTION_RANGE.max / 100,
      ),
      directions: optional(isArrayOf(direction, 1)),
      uiLanguage: optional(isOneOf('en', 'th')),
      theme: optional(isOneOf('system', 'light', 'dark')),
      lastBackupAt: optional(isNumber),
      backupReminderDismissedAt: optional(isNumber),
      welcomeDismissedAt: optional(isNumber),
      updatedAt: optional(isNumber),
    },
  },
  wordEdits: {
    key: 'wordId',
    shape: {
      wordId: isId,
      thai: optional(isString),
      exampleEn: optional(isString),
      exampleTh: optional(isString),
      verified: optional(isBoolean),
      updatedAt: isNumber,
    },
  },
  ignoredWords: {
    key: 'wordId',
    shape: { wordId: isId, ignoredAt: isNumber, updatedAt: optional(isNumber) },
  },
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Where the first bad value of a table is, if there is one. */
function findBadRow(table: BackupTable, rows: unknown[]): string | undefined {
  const { key, shape } = SHAPES[table]
  const seen = new Set<unknown>()
  for (const [index, row] of rows.entries()) {
    const at = `data.${table}[${String(index)}]`
    if (!isObject(row)) return at
    for (const [field, check] of Object.entries(shape)) {
      if (!check(row[field])) return `${at}.${field}`
    }
    // A card's id is made of the other two, and everything looks cards up by it.
    if (table === 'cards' && row.id !== `${String(row.wordId)}:${String(row.direction)}`) {
      return `${at}.id`
    }
    if (seen.has(row[key])) return `${at}.${key}`
    seen.add(row[key])
  }
  return undefined
}

/** Whether one row would be accepted in a backup. Sync checks rows with it too. */
export function isValidRow(table: BackupTable, row: unknown): boolean {
  return findBadRow(table, [row]) === undefined
}

const fail = (problem: BackupProblem): ParsedBackup => ({ ok: false, problem })
const invalid = (where: string) => fail({ kind: 'invalid', where })

/** `schemaVersion` is the version of this app's database. */
export function parseBackup(text: string, schemaVersion: number): ParsedBackup {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return fail({ kind: 'notJson' })
  }
  if (!isObject(file) || file.format !== BACKUP_FORMAT) return fail({ kind: 'wrongFormat' })

  const positive = isInteger(1, Number.MAX_SAFE_INTEGER)
  if (!positive(file.version)) return invalid('version')
  if ((file.version as number) > BACKUP_VERSION) return fail({ kind: 'newerVersion' })
  if (!positive(file.schemaVersion)) return invalid('schemaVersion')
  if ((file.schemaVersion as number) > schemaVersion) return fail({ kind: 'newerVersion' })
  if (typeof file.exportedAt !== 'string' || Number.isNaN(Date.parse(file.exportedAt))) {
    return invalid('exportedAt')
  }

  const { counts, data } = file
  if (!isObject(counts)) return invalid('counts')
  if (!isObject(data)) return invalid('data')
  for (const table of BACKUP_TABLES) {
    const rows = data[table]
    if (!Array.isArray(rows)) return invalid(`data.${table}`)
    // A file that lost rows along the way no longer matches its own counts.
    if (counts[table] !== rows.length) return invalid(`counts.${table}`)
    const bad = findBadRow(table, rows)
    if (bad !== undefined) return invalid(bad)
  }
  return { ok: true, backup: file as unknown as Backup }
}
