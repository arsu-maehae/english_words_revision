import { createEmptyCard } from 'ts-fsrs'
import { toStoredCard } from '../../db/mappers.ts'
import type { SyncKind, SyncRecord } from '../../types/sync.ts'
import { canonical, compareRecords, decide, mergeRecord } from './merge.ts'
import { isValidRecord, toRecord, toRow, type RowKind } from './records.ts'
import { nextStamp, settingsStamp } from './stamp.ts'

const record = (
  updatedAt: number,
  data: Record<string, unknown> = {},
  extra: Partial<SyncRecord> = {},
): SyncRecord => ({ kind: 'card', key: 'k', updatedAt, deleted: false, data, ...extra })

const tombstone = (updatedAt: number) => record(updatedAt, {}, { deleted: true })

describe('which version wins', () => {
  it('the later updatedAt', () => {
    const [older, newer] = [record(1, { reps: 9 }), record(2, { reps: 1 })]
    expect(mergeRecord(older, newer)).toBe(newer)
    expect(mergeRecord(newer, older)).toBe(newer)
  })

  it('on a tie, a deletion', () => {
    expect(mergeRecord(record(5, { reps: 9 }), tombstone(5))).toEqual(tombstone(5))
    expect(mergeRecord(tombstone(5), record(5, { reps: 9 }))).toEqual(tombstone(5))
  })

  it('then, for cards, more reviews', () => {
    const [few, many] = [record(5, { reps: 1, a: 'z' }), record(5, { reps: 2, a: 'a' })]
    expect(mergeRecord(few, many)).toBe(many)
    expect(mergeRecord(many, few)).toBe(many)
  })

  it('then the content, whichever order its fields are in', () => {
    expect(compareRecords(record(5, { a: 1, b: 2 }), record(5, { b: 2, a: 1 }))).toBe(0)
    const [a, b] = [record(5, { a: 1 }), record(5, { a: 2 })]
    expect(mergeRecord(a, b)).toBe(mergeRecord(b, a))
    expect(canonical({ b: [{ d: 1, c: undefined }], a: 1 })).toBe('{"a":1,"b":[{"d":1}]}')
  })

  it('a deletion beats an older live record and loses to a newer one', () => {
    expect(mergeRecord(record(4), tombstone(5)).deleted).toBe(true)
    expect(mergeRecord(record(6), tombstone(5)).deleted).toBe(false)
  })

  it('does not depend on the order versions are met in', () => {
    let seed = 7
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const random = () =>
      next(5) === 0
        ? tombstone(next(4))
        : record(next(4), { reps: next(3), x: ['a', 'b'][next(2)] })
    for (let i = 0; i < 2000; i++) {
      const [a, b, c] = [random(), random(), random()]
      expect(mergeRecord(a, b)).toEqual(mergeRecord(b, a))
      expect(mergeRecord(mergeRecord(a, b), c)).toEqual(mergeRecord(a, mergeRecord(b, c)))
      expect(mergeRecord(a, a)).toEqual(a)
    }
  })
})

describe('decide', () => {
  it('takes what is new, keeps what is newer here, and leaves equals alone', () => {
    expect(decide(undefined, record(1), 0)).toBe('take-remote')
    expect(decide(record(1), record(2), 0)).toBe('take-remote')
    expect(decide(record(3), record(2), 0)).toBe('keep-local')
    expect(decide(record(2), record(2), 0)).toBe('same')
    expect(decide(tombstone(1), record(2), 0)).toBe('take-remote')
    expect(decide(tombstone(3), record(2), 0)).toBe('keep-local')
    expect(decide(record(1), tombstone(2), 0)).toBe('take-remote')
  })

  it('erases a live record a reset covers, unless there is something newer', () => {
    expect(decide(undefined, record(5), 5)).toBe('erased')
    expect(decide(record(4), record(5), 9)).toBe('erased')
    expect(decide(tombstone(3), record(5), 9)).toBe('erased')
    expect(decide(record(10), record(5), 9)).toBe('keep-local')
    expect(decide(tombstone(10), record(5), 9)).toBe('keep-local')
    expect(decide(tombstone(9), record(5), 9)).toBe('erased')
    expect(decide(undefined, record(10), 9)).toBe('take-remote')
    // No reset: nothing is erased, however old.
    expect(decide(undefined, record(0), 0)).toBe('take-remote')
  })
})

describe('records', () => {
  const card = { ...toStoredCard('3000-a-n', 'en-th', createEmptyCard(new Date(0))), updatedAt: 9 }
  const log = {
    id: 4,
    cardId: card.id,
    syncId: `${card.id}@100`,
    reviewedAt: 100,
    rating: 3 as const,
    state: 0 as const,
    due: 100,
    stability: 1,
    difficulty: 1,
    elapsed_days: 0,
    last_elapsed_days: 0,
    scheduled_days: 1,
    learning_steps: 0,
  }
  const rows: [RowKind, Record<string, unknown>][] = [
    ['card', card],
    ['reviewLog', log],
    [
      'customDeck',
      { id: 'd', name: 'n', description: '', wordIds: [], createdAt: 1, updatedAt: 2 },
    ],
    ['wordEdit', { wordId: 'w', thai: 'ก', updatedAt: 3 }],
    ['ignoredWord', { wordId: 'w', ignoredAt: 1, updatedAt: 4 }],
    ['settings', { key: 'app', newCardsPerDay: 5, directions: ['en-th'], updatedAt: 6 }],
  ]

  it.each(rows)('a %s goes to a valid record and back', (kind, row) => {
    const sent = toRecord(kind, row as never)
    expect(sent).toBeDefined()
    if (sent === undefined) return
    expect(isValidRecord(sent)).toBe(true)
    expect(sent.data).not.toHaveProperty('updatedAt')
    const { id: _, ...withoutId } = row
    expect(toRow({ ...sent, kind })).toEqual(kind === 'reviewLog' ? withoutId : row)
  })

  it('never carries device-local settings, in either direction', () => {
    const sent = toRecord('settings', {
      key: 'app',
      newCardsPerDay: 5,
      theme: 'dark',
      uiLanguage: 'th',
      lastBackupAt: 1,
      updatedAt: 6,
    })
    expect(sent?.data).toEqual({ newCardsPerDay: 5 })
    const forged = { ...record(6), kind: 'settings' as const, key: 'app', data: { theme: 'dark' } }
    expect(toRow(forged)).toEqual({ key: 'app', updatedAt: 6 })
  })

  it('has nothing to say about settings never changed', () => {
    expect(toRecord('settings', { key: 'app', newCardsPerDay: 20 })).toBeUndefined()
    expect(settingsStamp({ key: 'app', theme: 'dark' })).toBeUndefined()
    expect(settingsStamp({ key: 'app', directions: ['th-en'] })).toBe(1)
  })

  const bad: [string, Partial<SyncRecord>][] = [
    ['an unknown kind', { kind: 'secret' as SyncKind }],
    ['an empty key', { key: '' }],
    ['no time', { updatedAt: Number.NaN }],
    ['a card under another key', { key: 'other:en-th' }],
    ['a card with a missing field', { data: { id: 'k' } }],
    ['a settings deletion', { kind: 'settings', key: 'app', deleted: true }],
    ['a reset of an unknown scope', { kind: 'reset', key: 'all', deleted: true }],
    ['data that is not an object', { data: [] as never }],
  ]
  it.each(bad)('refuses %s', (_, patch) => {
    const good = toRecord('card', card)
    if (good === undefined) throw new Error('no record')
    expect(isValidRecord({ ...good, ...patch })).toBe(false)
  })
})

describe('nextStamp', () => {
  it('is now, unless something replaced is as new or newer', () => {
    expect(nextStamp(100)).toBe(100)
    expect(nextStamp(100, 50, undefined)).toBe(100)
    expect(nextStamp(100, 100)).toBe(101)
    expect(nextStamp(100, 500, 300)).toBe(501)
  })
})
