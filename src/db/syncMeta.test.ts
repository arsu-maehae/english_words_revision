/** What every write leaves behind for sync. */
import { Rating, type Grade } from 'ts-fsrs'
import { newStoredCard, rate, schedulerConfig } from '../lib/scheduler/scheduler.ts'
import type { Backup } from '../lib/backup/format.ts'
import { exportBackup, restoreBackup } from './backupRepo.ts'
import * as cardRepo from './cardRepo.ts'
import { deleteAllData, resetProgress } from './dataRepo.ts'
import { db } from './db.ts'
import * as deckRepo from './deckRepo.ts'
import * as ignoredRepo from './ignoredRepo.ts'
import * as reviewRepo from './reviewRepo.ts'
import * as settingsRepo from './settingsRepo.ts'
import { getSyncState } from './syncMeta.ts'
import { linkDevice, resetDatabase } from './test-utils.ts'
import * as wordEditRepo from './wordEditRepo.ts'

const NOW = Date.UTC(2026, 2, 5, 9)
const CONFIG = schedulerConfig({ desiredRetention: 0.9 }, false)

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
})

const queued = async () =>
  (await db.outbox.toArray()).map((entry) => `${entry.kind} ${entry.key}`).sort()
const buried = async () =>
  (await db.tombstones.toArray()).map((row) => `${row.kind} ${row.key}`).sort()

async function answer(word: string, grade: Grade = Rating.Good, at = NOW) {
  const base = (await cardRepo.getCard(word, 'en-th')) ?? newStoredCard(word, 'en-th', at)
  const result = rate(base, grade, at, CONFIG)
  const logId = await reviewRepo.saveReview(result.card, result.log)
  return { logId, previous: base.reps === 0 ? undefined : base, result }
}

describe('a device that was never linked', () => {
  it('keeps no upload list, but remembers deletions', async () => {
    await answer('a')
    const deck = await deckRepo.createDeck({ name: 'x' })
    await ignoredRepo.ignore(['b'])
    await settingsRepo.update({ newCardsPerDay: 3 })
    expect(await queued()).toEqual([])

    await deckRepo.deleteDeck(deck.id)
    await ignoredRepo.unignore(['b'])
    expect(await buried()).toEqual([`customDeck ${deck.id}`, 'ignoredWord b'])
  })

  it('stamps every write', async () => {
    await answer('a')
    const deck = await deckRepo.createDeck({ name: 'x' })
    await ignoredRepo.ignore(['b'])
    await wordEditRepo.put({ wordId: 'c', thai: 'ก', updatedAt: NOW })
    await settingsRepo.update({ newCardsPerDay: 3 })
    for (const row of [
      (await db.cards.toArray())[0],
      deck,
      (await db.ignoredWords.toArray())[0],
      await db.wordEdits.get('c'),
      await db.settings.get('app'),
    ]) {
      expect(row?.updatedAt).toEqual(expect.any(Number))
    }
    expect((await db.reviewLogs.toArray())[0]?.syncId).toBe(`a:en-th@${String(NOW)}`)
  })
})

describe('a linked device', () => {
  beforeEach(() => linkDevice())

  it('queues every kind of write', async () => {
    await answer('a')
    const deck = await deckRepo.createDeck({ name: 'x' })
    await ignoredRepo.ignore(['b'])
    await wordEditRepo.put({ wordId: 'c', thai: 'ก', updatedAt: NOW })
    await settingsRepo.update({ newCardsPerDay: 3 })
    expect(await queued()).toEqual(
      [
        'card a:en-th',
        `customDeck ${deck.id}`,
        'ignoredWord b',
        `reviewLog a:en-th@${String(NOW)}`,
        'settings app',
        'wordEdit c',
      ].sort(),
    )
  })

  it('queues one entry per record, renewed on each write', async () => {
    const deck = await deckRepo.createDeck({ name: 'x' })
    const [first] = await db.outbox.toArray()
    await deckRepo.updateDeck(deck.id, { name: 'y' })
    const entries = await db.outbox.toArray()
    expect(entries).toHaveLength(1)
    expect(entries[0]?.rev).not.toBe(first?.rev)
  })

  it('saves the data and the upload list together or not at all', async () => {
    vi.spyOn(db.outbox, 'bulkPut').mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    await expect(answer('a')).rejects.toThrow()
    expect(await db.cards.count()).toBe(0)
    expect(await db.reviewLogs.count()).toBe(0)
    vi.restoreAllMocks()
  })

  it('does not count a write that changes nothing', async () => {
    const deck = await deckRepo.createDeck({ name: 'x', wordIds: ['a'] })
    await db.outbox.clear()
    await deckRepo.addWords(deck.id, ['a'])
    await deckRepo.removeWords(deck.id, ['zz'])
    await deckRepo.updateDeck(deck.id, { name: 'x' })
    expect((await deckRepo.getDeck(deck.id))?.updatedAt).toBe(deck.updatedAt)
    expect(await queued()).toEqual([])
  })

  it('never queues or re-dates settings for device-local changes', async () => {
    await settingsRepo.update({ theme: 'dark', uiLanguage: 'th', welcomeDismissedAt: NOW })
    await settingsRepo.update({ lastBackupAt: NOW, newCardsPerDay: 20 })
    expect(await queued()).toEqual([])
    expect(await db.settings.get('app')).not.toHaveProperty('updatedAt')
  })

  it('dates a write after the version it replaces, even with a slow clock', async () => {
    const future = Date.now() + 3_600_000
    await db.wordEdits.put({ wordId: 'c', thai: 'ก', updatedAt: future })
    await wordEditRepo.put({ wordId: 'c', thai: 'ข', updatedAt: Date.now() })
    expect((await db.wordEdits.get('c'))?.updatedAt).toBe(future + 1)
  })

  it('brings back a deleted record as newer than its deletion', async () => {
    await ignoredRepo.ignore(['b'])
    await ignoredRepo.unignore(['b'])
    const deletedAt = (await db.tombstones.get(['ignoredWord', 'b']))?.deletedAt ?? 0
    await ignoredRepo.ignore(['b'])
    expect(await buried()).toEqual([])
    expect((await db.ignoredWords.get('b'))?.updatedAt).toBeGreaterThan(deletedAt)
  })

  it('uploads an undo of a first answer as two deletions', async () => {
    const { logId } = await answer('a')
    await reviewRepo.undoReview({ cardId: 'a:en-th', previousCard: undefined, logId })
    expect(await buried()).toEqual(['card a:en-th', `reviewLog a:en-th@${String(NOW)}`])
    expect(await queued()).toEqual(['card a:en-th', `reviewLog a:en-th@${String(NOW)}`])
  })

  it('uploads an undo of a later answer as a newer version of the old card', async () => {
    await answer('a')
    const answered = (await cardRepo.getCard('a', 'en-th'))?.updatedAt ?? 0
    const second = await answer('a', Rating.Hard, NOW + 600_000)
    await reviewRepo.undoReview({
      cardId: 'a:en-th',
      previousCard: second.previous,
      logId: second.logId,
    })
    const card = await cardRepo.getCard('a', 'en-th')
    expect(card?.reps).toBe(1)
    expect(card?.updatedAt).toBeGreaterThan(answered)
    expect(await buried()).toEqual([`reviewLog a:en-th@${String(NOW + 600_000)}`])
  })

  it('tidies away a redundant edit without deleting it elsewhere', async () => {
    await wordEditRepo.put({ wordId: 'c', thai: 'ก', updatedAt: NOW })
    const shipped = () => ({ thai: 'ก', verified: false })
    // Not while it is still waiting to be uploaded.
    expect(await wordEditRepo.removeRedundant(shipped)).toBe(0)
    await db.outbox.clear()
    expect(await wordEditRepo.removeRedundant(shipped)).toBe(1)
    expect(await buried()).toEqual([])
    expect(await queued()).toEqual([])
  })
})

/** A card, a log, a deck, an edit and an ignored word. */
async function fill() {
  await answer('a')
  const deck = await deckRepo.createDeck({ name: 'x' })
  await wordEditRepo.put({ wordId: 'c', thai: 'ก', updatedAt: NOW })
  await ignoredRepo.ignore(['b'])
  await db.outbox.clear()
  return deck
}

describe('reset and delete while signed in', () => {
  beforeEach(() => linkDevice())

  it('reset leaves a tombstone for each card and log, and a reset marker', async () => {
    await fill()
    await resetProgress()
    expect(await db.cards.count()).toBe(0)
    expect(await db.reviewLogs.count()).toBe(0)
    expect(await db.customDecks.count()).toBe(1)
    const expected = ['card a:en-th', 'reset progress', `reviewLog a:en-th@${String(NOW)}`]
    expect(await buried()).toEqual(expected)
    expect(await queued()).toEqual(expected)
  })

  it('delete all does the same for everything, and uploads default settings', async () => {
    const deck = await fill()
    await settingsRepo.update({ newCardsPerDay: 3 })
    const changed = (await db.settings.get('app'))?.updatedAt ?? 0
    await deleteAllData()
    const expected = [
      'card a:en-th',
      `customDeck ${deck.id}`,
      'ignoredWord b',
      'reset everything',
      `reviewLog a:en-th@${String(NOW)}`,
      'wordEdit c',
    ].sort()
    expect(await buried()).toEqual(expected)
    expect(await queued()).toEqual([...expected, 'settings app'].sort())
    expect((await settingsRepo.get()).newCardsPerDay).toBe(20)
    expect((await db.settings.get('app'))?.updatedAt).toBeGreaterThan(changed)
    expect((await getSyncState()).userId).toBe('user-1')
  })

  it('dates new study after a reset, even by a clock that runs behind', async () => {
    const future = Date.now() + 3_600_000
    await db.tombstones.put({ kind: 'reset', key: 'progress', deletedAt: future })
    await answer('a')
    expect((await db.cards.toArray())[0]?.updatedAt).toBeGreaterThan(future)
    expect((await db.reviewLogs.toArray())[0]?.updatedAt).toBeGreaterThan(future)
  })
})

describe('reset and delete while signed out', () => {
  beforeEach(async () => {
    await linkDevice(false)
    await db.syncState.update('sync', { cursor: 'here' })
  })

  it('reset touches only this device, and re-reads the account at the next sign-in', async () => {
    await fill()
    await resetProgress()
    expect(await db.cards.count()).toBe(0)
    expect(await buried()).toEqual([])
    expect(await queued()).toEqual([])
    const state = await getSyncState()
    expect(state.userId).toBe('user-1')
    expect(state.cursor).toBeUndefined()
  })

  it('delete all unlinks the device and leaves no record of what was there', async () => {
    await fill()
    await deleteAllData()
    for (const table of [db.cards, db.customDecks, db.outbox, db.tombstones, db.syncState]) {
      expect(await table.count()).toBe(0)
    }
  })
})

describe('restore while signed out', () => {
  it('fills in what an older backup lacks, and unlinks the device', async () => {
    await fill()
    const backup = JSON.parse(JSON.stringify(await exportBackup(NOW))) as Backup
    for (const row of [...backup.data.cards, ...backup.data.customDecks]) delete row.updatedAt
    for (const log of backup.data.reviewLogs) delete log.syncId
    await linkDevice(false)
    await restoreBackup(backup)
    expect((await db.reviewLogs.toArray())[0]?.syncId).toBe(`a:en-th@${String(NOW)}`)
    expect((await db.cards.toArray())[0]?.updatedAt).toBe(NOW)
    expect((await db.customDecks.toArray())[0]?.updatedAt).toEqual(expect.any(Number))
    expect(await db.syncState.count()).toBe(0)
  })

  it('keeps sync bookkeeping out of backup files', async () => {
    await linkDevice()
    await fill()
    const backup = await exportBackup(NOW)
    expect(Object.keys(backup.data).sort()).toEqual([
      'cards',
      'customDecks',
      'ignoredWords',
      'reviewLogs',
      'settings',
      'wordEdits',
    ])
  })
})
