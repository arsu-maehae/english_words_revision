import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { parseBackup } from '../lib/backup/validateBackup.ts'
import { exportBackup, restoreBackup, schemaVersion } from './backupRepo.ts'
import { db } from './db.ts'
import { toStoredCard, toStoredReviewLog } from './mappers.ts'
import * as reviewLogRepo from './reviewLogRepo.ts'
import * as settingsRepo from './settingsRepo.ts'
import { resetDatabase } from './test-utils.ts'

const NOW = new Date(2026, 2, 5, 12).getTime()

/** A row or more in every table, written the way the app writes them. */
async function seed() {
  await settingsRepo.ensure()
  await settingsRepo.update({
    newCardsPerDay: 7,
    maxReviewsPerDay: 0,
    desiredRetention: 0.85,
    directions: ['en-th', 'th-en'],
    uiLanguage: 'th',
    theme: 'dark',
    backupReminderDismissedAt: 123,
    welcomeDismissedAt: 456,
  })
  let card = createEmptyCard(new Date(NOW))
  for (const [i, rating] of ([Rating.Good, Rating.Again, Rating.Easy] as const).entries()) {
    const at = new Date(NOW + i * 60_000)
    const next = fsrs().next(card, at, rating)
    card = next.card
    await reviewLogRepo.add({
      ...toStoredReviewLog('3000-cat:en-th', next.log),
      ...(i === 1 ? {} : { durationMs: 1000 + i }),
    })
  }
  await db.cards.add({ ...toStoredCard('3000-cat', 'en-th', card), updatedAt: NOW })
  const unseen = toStoredCard('gone-word', 'th-en', createEmptyCard(new Date(NOW)))
  await db.cards.add({ ...unseen, updatedAt: NOW })
  await db.customDecks.add({
    id: 'deck',
    name: 'Mine',
    description: 'two words',
    wordIds: ['3000-cat', '3000-dog'],
    createdAt: 5,
    updatedAt: 6,
  })
  await db.wordEdits.add({ wordId: '3000-cat', thai: 'เหมียว', exampleEn: '', updatedAt: 9 })
  await db.ignoredWords.add({ wordId: '3000-dog', ignoredAt: 11, updatedAt: 12 })
}

async function dump() {
  const out: Record<string, unknown[]> = {}
  for (const table of db.tables) out[table.name] = await table.toArray()
  return out
}

/** Export, as a file would carry it: through JSON and the validator. */
async function exported() {
  const text = JSON.stringify(await exportBackup(NOW))
  const parsed = parseBackup(text, schemaVersion())
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problem))
  return parsed.backup
}

/** The first row, which the seed always writes. */
function first<T>(rows: readonly T[]): T {
  const [row] = rows
  if (row === undefined) throw new Error('no rows')
  return row
}

beforeEach(resetDatabase)

describe('export and restore', () => {
  it('round-trips every table exactly, ids and all', async () => {
    await seed()
    // Ids with a hole in them must come back as they were.
    await db.reviewLogs.delete(first(await db.reviewLogs.toArray()).id)

    const backup = await exported()
    const before = await dump()
    expect(backup.schemaVersion).toBe(4)
    expect(backup.counts.reviewLogs).toBe(2)
    expect((await settingsRepo.get()).lastBackupAt).toBe(NOW)

    for (const table of db.tables) await table.clear()
    await restoreBackup(backup)

    expect(await dump()).toEqual(before)
    const highest = Math.max(...backup.data.reviewLogs.map((log) => log.id))
    const { id: _, ...entry } = first(backup.data.reviewLogs)
    const added = await reviewLogRepo.add(entry)
    expect(added).toBeGreaterThan(highest)
  })

  it('numbers new logs after the highest restored id, in an emptier database', async () => {
    await seed()
    const backup = await exported()
    const log = first(backup.data.reviewLogs)
    backup.data.reviewLogs = [{ ...log, id: 5000 }]
    await restoreBackup(backup)
    const { id: _, ...entry } = log
    expect(await reviewLogRepo.add(entry)).toBe(5001)
  })

  it('replaces what was there', async () => {
    await seed()
    const backup = await exported()
    await db.ignoredWords.add({ wordId: 'later', ignoredAt: 1 })
    await settingsRepo.update({ newCardsPerDay: 99 })
    await restoreBackup(backup)
    expect(await db.ignoredWords.count()).toBe(1)
    expect((await settingsRepo.get()).newCardsPerDay).toBe(7)
  })

  it('leaves a settings row even if the backup had none', async () => {
    const backup = await exported()
    backup.data.settings = []
    await restoreBackup(backup)
    expect(await db.settings.count()).toBe(1)
  })

  it('changes nothing if any row is refused', async () => {
    await seed()
    const backup = await exported()
    await settingsRepo.update({ newCardsPerDay: 3 })
    const before = await dump()
    // The last table fails: everything written before it must be undone.
    backup.data.ignoredWords.push(first(backup.data.ignoredWords))
    await expect(restoreBackup(backup)).rejects.toThrow()
    expect(await dump()).toEqual(before)
  })
})
