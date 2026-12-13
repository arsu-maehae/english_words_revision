import Dexie from 'dexie'
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { syncIdOf } from '../lib/sync/stamp.ts'
import type { StoredCard } from '../types/card.ts'
import type { NewReviewLogEntry } from '../types/review.ts'
import { createDatabase, SCHEMA_V1, SCHEMA_V2, SCHEMA_V3 } from './db.ts'
import { toStoredCard, toStoredReviewLog } from './mappers.ts'

const NOW = new Date('2026-03-01T09:00:00.000Z')
let counter = 0
const freshName = () => `migration-v4-${String(++counter)}`

function reviews(count: number) {
  const cards = new Map<string, StoredCard>()
  const logs: NewReviewLogEntry[] = []
  for (let i = 0; i < count; i++) {
    const word = `3000-w${String(i % 40)}-n`
    const direction = i % 3 === 0 ? 'th-en' : 'en-th'
    const at = new Date(NOW.getTime() + i * 60_000)
    const result = fsrs().next(createEmptyCard(NOW), at, Rating.Good)
    const card = toStoredCard(word, direction, result.card)
    cards.set(card.id, card)
    const log = toStoredReviewLog(card.id, result.log)
    logs.push(i % 2 === 0 ? { ...log, durationMs: 1000 + i } : log)
  }
  return { cards: [...cards.values()], logs }
}

/** A database exactly as version 3 shipped, with every table filled. */
async function createV3Database(name: string, settings: Record<string, unknown>) {
  const v3 = new Dexie(name)
  v3.version(1).stores(SCHEMA_V1)
  v3.version(2).stores(SCHEMA_V2)
  v3.version(3).stores(SCHEMA_V3)
  const { cards, logs } = reviews(120)
  // A card that has never been reviewed has no last_review.
  const unseen = toStoredCard('3000-unseen-n', 'en-th', createEmptyCard(NOW))
  await v3.table('cards').bulkPut([...cards, unseen])
  await v3.table('reviewLogs').bulkAdd(logs)
  await v3.table('settings').put({ key: 'app', ...settings })
  await v3.table('customDecks').put({
    id: 'deck-1',
    name: 'Mine',
    description: 'd',
    wordIds: ['3000-w1-n', '3000-w2-n'],
    createdAt: 111,
  })
  await v3
    .table('wordEdits')
    .put({ wordId: '3000-w1-n', thai: 'ก', verified: true, updatedAt: 222 })
  await v3.table('ignoredWords').put({ wordId: '3000-w3-n', ignoredAt: 333 })

  const before: Record<string, Record<string, unknown>[]> = {}
  for (const table of v3.tables)
    before[table.name] = await v3.table<Record<string, unknown>>(table.name).toArray()
  v3.close()
  return before
}

async function open(name: string) {
  const v4 = createDatabase(name)
  await v4.open()
  return v4
}

const CHANGED = { newCardsPerDay: 7, theme: 'dark', uiLanguage: 'th' }

describe('schema v3 -> v4 upgrade', () => {
  it('keeps every row, adding only the sync fields', async () => {
    const name = freshName()
    const before = await createV3Database(name, CHANGED)
    const v4 = await open(name)
    expect(v4.verno).toBe(4)
    for (const [table, rows] of Object.entries(before)) {
      const after = await v4.table<Record<string, unknown>>(table).toArray()
      expect(after).toHaveLength(rows.length)
      after.forEach((row, i) => {
        expect(row).toMatchObject(rows[i] ?? {})
        const added = Object.keys(row).filter((field) => !(field in (rows[i] ?? {})))
        expect(added.every((field) => field === 'updatedAt' || field === 'syncId')).toBe(true)
      })
    }
    await v4.delete()
  })

  it('takes each updatedAt from the row itself, not from the clock', async () => {
    const name = freshName()
    await createV3Database(name, CHANGED)
    const v4 = await open(name)
    for (const card of await v4.cards.toArray()) {
      expect(card.updatedAt).toBe(card.last_review ?? card.due)
    }
    expect((await v4.customDecks.get('deck-1'))?.updatedAt).toBe(111)
    expect((await v4.wordEdits.get('3000-w1-n'))?.updatedAt).toBe(222)
    expect((await v4.ignoredWords.get('3000-w3-n'))?.updatedAt).toBe(333)
    // Settings the user had changed beat untouched defaults, and nothing else.
    expect((await v4.settings.get('app'))?.updatedAt).toBe(1)
    await v4.delete()
  })

  it('leaves untouched settings without a time, device-local choices included', async () => {
    const name = freshName()
    await createV3Database(name, { newCardsPerDay: 20, theme: 'dark', uiLanguage: 'th' })
    const v4 = await open(name)
    expect(await v4.settings.get('app')).not.toHaveProperty('updatedAt')
    await v4.delete()
  })

  it('backfills syncId on every log and indexes it', async () => {
    const name = freshName()
    await createV3Database(name, CHANGED)
    const v4 = await open(name)
    const logs = await v4.reviewLogs.toArray()
    expect(logs).toHaveLength(120)
    for (const log of logs) expect(log.syncId).toBe(syncIdOf(log))
    const [first] = logs
    expect(
      await v4.reviewLogs
        .where('syncId')
        .equals(first?.syncId ?? '')
        .count(),
    ).toBe(1)
    await v4.delete()
  })

  it('keeps the older indexes working and adds empty bookkeeping tables', async () => {
    const name = freshName()
    await createV3Database(name, CHANGED)
    const v4 = await open(name)
    const cardId = '3000-w1-n:en-th'
    expect(await v4.reviewLogs.where('cardId').equals(cardId).count()).toBeGreaterThan(0)
    expect(
      await v4.reviewLogs
        .where('[cardId+reviewedAt]')
        .between([cardId, Dexie.minKey], [cardId, Dexie.maxKey])
        .count(),
    ).toBeGreaterThan(0)
    expect(
      await v4.cards.where('[direction+due]').between(['en-th', 0], ['en-th', Infinity]).count(),
    ).toBeGreaterThan(0)
    for (const table of [v4.outbox, v4.tombstones, v4.syncState]) {
      expect(await table.count()).toBe(0)
    }
    await v4.delete()
  })

  it('does not fail on two logs of the same card and time', async () => {
    const name = freshName()
    await createV3Database(name, CHANGED)
    const v3 = new Dexie(name)
    await v3.open()
    const { id: _, ...copy } = (await v3.table<Record<string, unknown>>('reviewLogs').get(1)) ?? {}
    await v3.table('reviewLogs').add(copy)
    v3.close()
    const v4 = await open(name)
    expect(await v4.reviewLogs.count()).toBe(121)
    await v4.delete()
  })
})
