import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import { toStoredReviewLog } from '../../db/mappers.ts'
import { newStoredCard } from '../scheduler/scheduler.ts'
import { backupFileName, countUnknownCards, makeBackup, type BackupData } from './format.ts'
import { shouldRemindBackup } from './reminder.ts'
import { parseBackup } from './validateBackup.ts'

const SCHEMA = 3
const NOW = new Date(2026, 2, 5, 12).getTime()

/** The first row, which the fixtures always have. */
function first<T>(rows: readonly T[]): T {
  const [row] = rows
  if (row === undefined) throw new Error('no rows')
  return row
}

/** A log row as the app would write it. */
function reviewLog() {
  const at = new Date(1)
  const { log } = fsrs().next(createEmptyCard(at), at, Rating.Good)
  return { ...toStoredReviewLog('3000-cat:en-th', log), id: 7, durationMs: 900 }
}

const data = (): BackupData => ({
  cards: [{ ...newStoredCard('3000-cat', 'en-th', 1), state: State.Review, reps: 1 }],
  reviewLogs: [reviewLog()],
  customDecks: [{ id: 'd', name: 'Mine', description: '', wordIds: ['3000-cat'], createdAt: 1 }],
  settings: [{ key: 'app', newCardsPerDay: 5, directions: ['en-th'], lastBackupAt: 1 }],
  wordEdits: [{ wordId: '3000-cat', thai: 'แมว', verified: true, updatedAt: 1 }],
  ignoredWords: [{ wordId: '3000-dog', ignoredAt: 1 }],
})

const good = () => makeBackup(data(), NOW, SCHEMA)
const parse = (value: unknown) => parseBackup(JSON.stringify(value), SCHEMA)
const problem = (value: unknown) => {
  const parsed = parse(value)
  return parsed.ok ? undefined : parsed.problem
}

describe('parseBackup', () => {
  it('accepts what the app writes, and returns the rows untouched', () => {
    const parsed = parse(good())
    expect(parsed.ok && parsed.backup).toEqual(good())
    expect(good().counts).toEqual({
      cards: 1,
      reviewLogs: 1,
      customDecks: 1,
      settings: 1,
      wordEdits: 1,
      ignoredWords: 1,
    })
  })

  it('accepts an empty backup and an older schema version', () => {
    const empty = makeBackup(
      {
        cards: [],
        reviewLogs: [],
        customDecks: [],
        settings: [],
        wordEdits: [],
        ignoredWords: [],
      },
      NOW,
      2,
    )
    expect(parse(empty).ok).toBe(true)
  })

  it.each([
    ['nothing', ''],
    ['half a file', JSON.stringify(good()).slice(0, 200)],
    ['not JSON', 'word,thai\ncat,แมว'],
  ])('refuses %s', (_name, text) => {
    expect(parseBackup(text, SCHEMA)).toEqual({ ok: false, problem: { kind: 'notJson' } })
  })

  it.each([
    ['another format', { ...good(), format: 'anki' }],
    ['the edits export', { exportedAt: 'x', edits: [] }],
    ['an array', [good()]],
    ['a number', 5],
    ['null', null],
  ])('refuses %s', (_name, value) => {
    expect(problem(value)).toEqual({ kind: 'wrongFormat' })
  })

  it('refuses a newer file version or database schema', () => {
    expect(problem({ ...good(), version: 2 })).toEqual({ kind: 'newerVersion' })
    expect(problem({ ...good(), schemaVersion: SCHEMA + 1 })).toEqual({ kind: 'newerVersion' })
  })

  /** A backup with one row of one table changed. */
  const broken = (table: keyof BackupData, patch: Record<string, unknown>) => {
    const file = good()
    Object.assign(first<object>(file.data[table]), patch)
    return file
  }

  it.each([
    ['cards', 'due', '2026-01-01'],
    ['cards', 'state', 4],
    ['cards', 'direction', 'en-fr'],
    ['cards', 'id', 'something-else'],
    ['cards', 'reps', undefined],
    ['reviewLogs', 'id', 0],
    ['reviewLogs', 'rating', 9],
    ['reviewLogs', 'reviewedAt', null],
    ['reviewLogs', 'durationMs', 'fast'],
    ['customDecks', 'wordIds', 'cat'],
    ['customDecks', 'name', 5],
    ['settings', 'key', 'other'],
    ['settings', 'newCardsPerDay', 2001],
    ['settings', 'newCardsPerDay', -1],
    ['settings', 'newCardsPerDay', '20'],
    ['settings', 'desiredRetention', 0.5],
    ['settings', 'directions', []],
    ['settings', 'theme', 'blue'],
    ['wordEdits', 'verified', 'yes'],
    ['wordEdits', 'updatedAt', undefined],
    ['ignoredWords', 'wordId', ''],
  ] as const)('refuses %s with a bad %s', (table, field, value) => {
    expect(problem(broken(table, { [field]: value }))).toEqual({
      kind: 'invalid',
      where: `data.${table}[0].${field}`,
    })
  })

  it('accepts the largest daily limit of new cards', () => {
    expect(parse(broken('settings', { newCardsPerDay: 2000 })).ok).toBe(true)
  })

  it.each([
    ['no data', { ...good(), data: undefined }, 'data'],
    [
      'a missing table',
      { ...good(), data: { ...data(), ignoredWords: undefined } },
      'data.ignoredWords',
    ],
    ['a table that is not a list', { ...good(), data: { ...data(), cards: {} } }, 'data.cards'],
    [
      'a row that is not an object',
      { ...good(), data: { ...data(), cards: [null] } },
      'data.cards[0]',
    ],
    ['no counts', { ...good(), counts: undefined }, 'counts'],
    ['lost rows', { ...good(), data: { ...data(), reviewLogs: [] } }, 'counts.reviewLogs'],
    ['a bad date', { ...good(), exportedAt: 'yesterday' }, 'exportedAt'],
    ['no version', { ...good(), version: undefined }, 'version'],
    ['no schema version', { ...good(), schemaVersion: '3' }, 'schemaVersion'],
  ])('refuses %s', (_name, value, where) => {
    expect(problem(value)).toEqual({ kind: 'invalid', where })
  })

  it('refuses the same key twice', () => {
    const rows = data()
    rows.reviewLogs.push({ ...first(rows.reviewLogs) })
    expect(problem(makeBackup(rows, NOW, SCHEMA))).toEqual({
      kind: 'invalid',
      where: 'data.reviewLogs[1].id',
    })
  })
})

describe('backup details', () => {
  it('names the file by the local date', () => {
    expect(backupFileName(NOW)).toBe('vocab-srs-backup-2026-03-05.json')
  })

  it('counts cards for words the vocabulary lacks', () => {
    const known = new Map([['3000-cat', 1]])
    expect(countUnknownCards([{ wordId: '3000-cat' }, { wordId: 'gone' }], known)).toBe(1)
  })
})

describe('shouldRemindBackup', () => {
  const DAY = 86_400_000
  const base = { reviews: 50, lastBackupAt: undefined, dismissedAt: undefined, now: NOW }

  it('needs 50 reviews', () => {
    expect(shouldRemindBackup(base)).toBe(true)
    expect(shouldRemindBackup({ ...base, reviews: 49 })).toBe(false)
  })

  it('waits until the last backup is over 14 days old', () => {
    expect(shouldRemindBackup({ ...base, lastBackupAt: NOW - 14 * DAY })).toBe(false)
    expect(shouldRemindBackup({ ...base, lastBackupAt: NOW - 14 * DAY - 1 })).toBe(true)
  })

  it('stays away for 7 days once dismissed', () => {
    expect(shouldRemindBackup({ ...base, dismissedAt: NOW - 7 * DAY + 1 })).toBe(false)
    expect(shouldRemindBackup({ ...base, dismissedAt: NOW - 7 * DAY })).toBe(true)
  })
})
