import Dexie from 'dexie'
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import type { StoredCard } from '../types/card.ts'
import type { NewReviewLogEntry } from '../types/review.ts'
import { createDatabase, SCHEMA_V1, SCHEMA_V2 } from './db.ts'
import { toStoredCard, toStoredReviewLog } from './mappers.ts'

const NOW = new Date('2026-03-01T09:00:00.000Z')
let counter = 0
/** A unique database name per test, so tests never share data. */
const freshName = () => `migration-test-${String(++counter)}`

function sampleReview(wordId: string, at: Date): { card: StoredCard; log: NewReviewLogEntry } {
  const result = fsrs().next(createEmptyCard(NOW), at, Rating.Good)
  const card = toStoredCard(wordId, 'en-th', result.card)
  return { card, log: toStoredReviewLog(card.id, result.log) }
}

/** Create a database exactly as version 1 shipped, fill it, and close it. */
async function createV1Database(name: string) {
  const v1 = new Dexie(name)
  v1.version(1).stores(SCHEMA_V1)
  const a = sampleReview('3000-a-n', new Date(NOW.getTime() + 1000))
  const b = sampleReview('3000-b-n', new Date(NOW.getTime() + 2000))
  const a2 = sampleReview('3000-a-n', new Date(NOW.getTime() + 3000))
  await v1.table('cards').bulkPut([a.card, b.card])
  await v1.table('reviewLogs').bulkAdd([a.log, b.log, a2.log])
  await v1.table('settings').put({ key: 'app', newCardsPerDay: 7, uiLanguage: 'th' })
  await v1.table('customDecks').put({
    id: 'deck-1',
    name: 'Mine',
    description: '',
    wordIds: ['3000-a-n'],
    createdAt: 1,
  })
  await v1.table('wordEdits').put({ wordId: '3000-a-n', thai: 'ก', updatedAt: 5 })
  v1.close()
  return { a, b, a2 }
}

describe('schema v1 -> v2 upgrade', () => {
  it('keeps every row of every table', async () => {
    const name = freshName()
    const { a, b } = await createV1Database(name)

    const v2 = createDatabase(name)
    await v2.open()
    expect(v2.verno).toBe(4) // opens straight at the latest version
    expect(await v2.cards.count()).toBe(2)
    // Version 4 added a time to each row; nothing else changed.
    expect(await v2.cards.get(a.card.id)).toEqual({ ...a.card, updatedAt: a.card.last_review })
    expect(await v2.cards.get(b.card.id)).toEqual({ ...b.card, updatedAt: b.card.last_review })
    expect(await v2.reviewLogs.count()).toBe(3)
    expect(await v2.settings.get('app')).toEqual({
      key: 'app',
      newCardsPerDay: 7,
      uiLanguage: 'th',
      updatedAt: 1,
    })
    expect(await v2.customDecks.count()).toBe(1)
    expect((await v2.wordEdits.get('3000-a-n'))?.thai).toBe('ก')
    v2.close()
    await v2.delete()
  })

  it('keeps the existing indexes working', async () => {
    const name = freshName()
    const { a } = await createV1Database(name)
    const v2 = createDatabase(name)
    expect(await v2.cards.where('wordId').equals('3000-a-n').count()).toBe(1)
    expect(
      await v2.cards.where('[direction+due]').between(['en-th', 0], ['en-th', Infinity]).count(),
    ).toBe(2)
    expect(await v2.reviewLogs.where('cardId').equals(a.card.id).count()).toBe(2)
    expect(await v2.reviewLogs.where('reviewedAt').above(0).count()).toBe(3)
    v2.close()
    await v2.delete()
  })

  it('adds the [cardId+reviewedAt] index, usable on rows written before the upgrade', async () => {
    const name = freshName()
    const { a, a2 } = await createV1Database(name)
    const v2 = createDatabase(name)
    expect(v2.reviewLogs.schema.idxByName['[cardId+reviewedAt]']).toBeDefined()
    const history = await v2.reviewLogs
      .where('[cardId+reviewedAt]')
      .between([a.card.id, Dexie.minKey], [a.card.id, Dexie.maxKey])
      .toArray()
    expect(history.map((row) => row.reviewedAt)).toEqual([a.log.reviewedAt, a2.log.reviewedAt])
    v2.close()
    await v2.delete()
  })

  it('a database created fresh has the same schema', async () => {
    const name = freshName()
    const database = createDatabase(name)
    await database.open()
    expect(database.tables.map((t) => t.name).sort()).toEqual(
      [
        'cards',
        'customDecks',
        'ignoredWords',
        'outbox',
        'reviewLogs',
        'settings',
        'syncState',
        'tombstones',
        'wordEdits',
      ].sort(),
    )
    expect(database.reviewLogs.schema.idxByName['[cardId+reviewedAt]']).toBeDefined()
    expect(database.cards.schema.idxByName['[direction+due]']).toBeDefined()
    database.close()
    await database.delete()
  })
})

/** Create a database exactly as version 2 shipped, fill every table, and close it. */
async function createV2Database(name: string) {
  const v2 = new Dexie(name)
  v2.version(1).stores(SCHEMA_V1)
  v2.version(2).stores(SCHEMA_V2)
  const a = sampleReview('3000-a-n', new Date(NOW.getTime() + 1000))
  const b = sampleReview('3000-b-n', new Date(NOW.getTime() + 2000))
  await v2.table('cards').bulkPut([a.card, b.card])
  await v2.table('reviewLogs').bulkAdd([a.log, { ...b.log, durationMs: 1500 }])
  await v2.table('settings').put({ key: 'app', newCardsPerDay: 7, uiLanguage: 'th' })
  await v2.table('customDecks').put({
    id: 'deck-1',
    name: 'Mine',
    description: 'd',
    wordIds: ['3000-a-n', '3000-b-n'],
    createdAt: 1,
  })
  await v2.table('wordEdits').put({ wordId: '3000-a-n', thai: 'ก', verified: true, updatedAt: 5 })

  const snapshot: Record<string, unknown[]> = {}
  for (const table of v2.tables) snapshot[table.name] = await table.toArray()
  v2.close()
  return { a, snapshot }
}

describe('schema v2 -> v3 upgrade', () => {
  it('keeps every row of every table exactly as it was', async () => {
    const name = freshName()
    const { snapshot } = await createV2Database(name)

    const v3 = createDatabase(name)
    await v3.open()
    expect(v3.verno).toBe(4)
    expect(Object.keys(snapshot)).toHaveLength(5)
    for (const [table, rows] of Object.entries(snapshot)) {
      expect(rows.length).toBeGreaterThan(0)
      // Without the fields version 4 added, every row is as it was.
      const now = (await v3.table<Record<string, unknown>>(table).toArray()).map(
        ({ syncId: _, updatedAt, ...row }) => (table === 'wordEdits' ? { ...row, updatedAt } : row),
      )
      expect(now).toEqual(rows)
    }
    v3.close()
    await v3.delete()
  })

  it('adds an empty, usable ignoredWords table and keeps the old indexes', async () => {
    const name = freshName()
    const { a } = await createV2Database(name)
    const v3 = createDatabase(name)

    expect(await v3.ignoredWords.count()).toBe(0)
    await v3.ignoredWords.put({ wordId: '3000-a-n', ignoredAt: 9 })
    expect(await v3.ignoredWords.get('3000-a-n')).toEqual({ wordId: '3000-a-n', ignoredAt: 9 })
    expect(
      await v3.reviewLogs
        .where('[cardId+reviewedAt]')
        .between([a.card.id, Dexie.minKey], [a.card.id, Dexie.maxKey])
        .count(),
    ).toBe(1)
    expect(
      await v3.cards.where('[direction+due]').between(['en-th', 0], ['en-th', Infinity]).count(),
    ).toBe(2)
    v3.close()
    await v3.delete()
  })
})
