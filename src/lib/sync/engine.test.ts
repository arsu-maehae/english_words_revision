/**
 * Devices syncing through the in-memory server, using the real repositories.
 * Each device is its own database; `on(device, …)` points `db` at it.
 */
import { Rating, State, type Grade } from 'ts-fsrs'
import * as backupRepo from '../../db/backupRepo.ts'
import * as cardRepo from '../../db/cardRepo.ts'
import { deleteAllData, resetProgress } from '../../db/dataRepo.ts'
import * as dbModule from '../../db/db.ts'
import type * as DbModule from '../../db/db.ts'
import * as deckRepo from '../../db/deckRepo.ts'
import * as ignoredRepo from '../../db/ignoredRepo.ts'
import * as reviewRepo from '../../db/reviewRepo.ts'
import * as settingsRepo from '../../db/settingsRepo.ts'
import * as syncStateRepo from '../../db/syncStateRepo.ts'
import * as wordEditRepo from '../../db/wordEditRepo.ts'
import { SYNCED_SETTINGS } from '../../types/settings.ts'
import { newStoredCard, rate, schedulerConfig } from '../scheduler/scheduler.ts'
import {
  APPLY_CHUNK,
  createSyncEngine,
  PUSH_BATCH,
  type SyncEngine,
  type SyncResult,
} from './engine.ts'
import { MAX_AHEAD_MS } from './clockSkew.ts'
import * as syncRepo from '../../db/syncRepo.ts'
import { createFakeServer, type FakeClient } from './fakeBackend.ts'
import { canonical } from './merge.ts'

vi.mock('../../db/db.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof DbModule>()
  let current: object = {}
  const db = new Proxy(
    {},
    {
      get(_, property) {
        const value: unknown = Reflect.get(current, property)
        return typeof value === 'function' ? (value.bind(current) as unknown) : value
      },
    },
  )
  return {
    ...actual,
    db,
    use: (next: object) => {
      current = next
    },
  }
})

const pointDbAt = (dbModule as unknown as { use: (db: DbModule.VocabSrsDb) => void }).use
const CONFIG = schedulerConfig({ desiredRetention: 0.9 }, false)
const START = Date.UTC(2026, 2, 5, 9)

interface Device {
  database: DbModule.VocabSrsDb
  backend: FakeClient
  engine: SyncEngine
  /** How far this device's clock is off. */
  skew: number
}

let server = createFakeServer({ pageSize: 50 })
let counter = 0
let time = START
const databases: DbModule.VocabSrsDb[] = []

/** Run something on a device, at the time its clock shows. */
async function on<T>(device: Device, work: () => Promise<T> | T): Promise<T> {
  pointDbAt(device.database)
  time += 1000
  vi.setSystemTime(time + device.skew)
  return work()
}

async function newDevice(userId = 'alice', skew = 0): Promise<Device> {
  const database = dbModule.createDatabase(`engine-${String(++counter)}`)
  databases.push(database)
  const backend = server.client(userId)
  const device = { database, backend, engine: createSyncEngine({ backend, userId }), skew }
  await on(device, () => settingsRepo.ensure())
  return device
}

const sync = (device: Device): Promise<SyncResult> => on(device, () => device.engine.syncOnce())

/** Sync every device until none of them has anything left to send or receive. */
async function settle(...devices: Device[]): Promise<void> {
  for (let round = 0; round < 10; round++) {
    let moved = 0
    for (const device of devices) {
      const result = await sync(device)
      expect(result.status).toBe('ok')
      moved += result.pushed
      moved += await on(device, () => device.database.outbox.count())
    }
    if (moved === 0) return
  }
  throw new Error('did not become quiet')
}

/** What a device holds that should be the same everywhere. */
async function snapshot(device: Device) {
  return on(device, async () => {
    const d = device.database
    const sorted = (rows: unknown[]) => rows.map(canonical).sort()
    const settings = await settingsRepo.get()
    return {
      cards: sorted(await d.cards.toArray()),
      logs: sorted((await d.reviewLogs.toArray()).map(({ id: _, ...log }) => log)),
      decks: sorted(await d.customDecks.toArray()),
      edits: sorted(await d.wordEdits.toArray()),
      ignored: sorted(await d.ignoredWords.toArray()),
      settings: canonical(SYNCED_SETTINGS.map((field) => settings[field])),
    }
  })
}

async function answer(word: string, grade: Grade = Rating.Good) {
  const now = Date.now()
  const existing = await cardRepo.getCard(word, 'en-th')
  const card = existing ?? newStoredCard(word, 'en-th', now)
  const result = rate(card, grade, now, CONFIG)
  const logId = await reviewRepo.saveReview(result.card, result.log)
  return { cardId: card.id, previousCard: existing, logId }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  server = createFakeServer({ pageSize: 50 })
  time = START
})

afterEach(async () => {
  vi.useRealTimers()
  for (const database of databases.splice(0)) await database.delete()
})

describe('two devices', () => {
  it('share study progress, decks, edits, ignored words and synced settings', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await on(a, async () => {
      await answer('cat')
      await deckRepo.createDeck({ name: 'Mine', wordIds: ['cat'] })
      await wordEditRepo.put({ wordId: 'cat', thai: 'ก', updatedAt: Date.now() })
      await ignoredRepo.ignore(['dog'])
      await settingsRepo.update({ newCardsPerDay: 7, theme: 'dark', uiLanguage: 'th' })
    })
    await on(b, () => settingsRepo.update({ theme: 'light' }))
    await settle(a, b)
    expect(await snapshot(b)).toEqual(await snapshot(a))
    expect((await snapshot(b)).logs).toHaveLength(1)
    const settings = await on(b, () => settingsRepo.get())
    expect(settings).toMatchObject({ newCardsPerDay: 7, theme: 'light', uiLanguage: 'en' })
    const sent = server.records('alice').find((record) => record.kind === 'settings')
    expect(Object.keys(sent?.data ?? {}).sort()).toEqual([...SYNCED_SETTINGS].sort())
  })

  it('share a daily limit of new cards up to 2000', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await on(a, () => settingsRepo.update({ newCardsPerDay: 2000 }))
    await settle(a, b)
    expect((await on(b, () => settingsRepo.get())).newCardsPerDay).toBe(2000)
  })

  it('keep both logs of a card reviewed on each offline; the later schedule wins', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await on(a, () => answer('cat'))
    await on(b, () => answer('cat', Rating.Easy))
    await settle(a, b)
    expect((await snapshot(a)).logs).toHaveLength(2)
    expect(await snapshot(b)).toEqual(await snapshot(a))
    const cards = await on(a, () => a.database.cards.toArray())
    const logs = await on(a, () => a.database.reviewLogs.orderBy('reviewedAt').toArray())
    expect(cards[0]?.last_review).toBe(logs[1]?.reviewedAt)
    expect(cards[0]?.reps).toBe(1)
  })

  it('changes nothing when a sync is run again', async () => {
    const a = await newDevice()
    await on(a, () => answer('cat'))
    await sync(a)
    const before = [await snapshot(a), server.records('alice')]
    const second = await sync(a)
    const third = await sync(a)
    expect([await snapshot(a), server.records('alice')]).toEqual(before)
    expect(second).toEqual({ status: 'ok', pulled: 2, pushed: 0 })
    expect(third).toEqual({ status: 'ok', pulled: 0, pushed: 0 })
  })

  it('does not send back what it has just received', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await on(a, async () => {
      await answer('cat')
      await deckRepo.createDeck({ name: 'Mine' })
      await ignoredRepo.ignore(['dog'])
      await ignoredRepo.unignore(['dog'])
      await settingsRepo.update({ newCardsPerDay: 7 })
      await resetProgress()
      await answer('cow')
    })
    await sync(a)
    await sync(b)
    const result = await sync(b)
    expect(result.pushed).toBe(0)
    expect(b.backend.pushes).toEqual([])
    expect(await on(b, () => b.database.outbox.count())).toBe(0)
  })

  it('does nothing while offline and catches up afterwards', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await settle(a, b)
    a.backend.offline = true
    await on(a, () => answer('cat'))
    expect((await sync(a)).status).toBe('offline')
    expect(await on(a, () => a.database.outbox.count())).toBe(2)
    expect(a.backend.pushes).toEqual([])
    await on(b, () => answer('dog'))
    await sync(b)
    a.backend.offline = false
    await settle(a, b)
    expect((await snapshot(a)).logs).toHaveLength(2)
    expect(await snapshot(b)).toEqual(await snapshot(a))
  })

  it('reports an expired session without losing anything', async () => {
    const a = await newDevice()
    await sync(a)
    await on(a, () => answer('cat'))
    a.backend.signedOut = true
    expect((await sync(a)).status).toBe('signed-out')
    expect(await on(a, () => a.database.outbox.count())).toBe(2)
    a.backend.signedOut = false
    expect((await sync(a)).pushed).toBe(2)
  })

  it('carries on after a connection lost half way through a push', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await sync(a)
    await on(a, () => ignoredRepo.ignore(['w1', 'w2', 'w3', 'w4']))
    a.backend.cutPush = 1
    expect((await sync(a)).status).toBe('offline')
    expect(server.records('alice')).toHaveLength(2)
    expect(await on(a, () => a.database.outbox.count())).toBe(4)
    await settle(a, b)
    expect((await snapshot(b)).ignored).toHaveLength(4)
  })

  it('carries on after a connection lost between two pages of a pull', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await settle(a, b)
    await on(a, () => ignoredRepo.ignore(Array.from({ length: 120 }, (_, i) => `w${String(i)}`)))
    await sync(a)
    b.backend.cutPull = 2
    expect(await sync(b)).toMatchObject({ status: 'offline', pulled: 50 })
    expect((await snapshot(b)).ignored).toHaveLength(50)
    expect(await sync(b)).toMatchObject({ status: 'ok', pulled: 70 })
    expect((await snapshot(b)).ignored).toHaveLength(120)
  })

  it('keeps a change made while a push is under way', async () => {
    const a = await newDevice()
    const deck = await on(a, () => deckRepo.createDeck({ name: 'one' }))
    const push = a.backend.push.bind(a.backend)
    a.backend.push = async (records) => {
      await push(records)
      a.backend.push = push
      await deckRepo.updateDeck(deck.id, { name: 'two' })
    }
    await sync(a)
    expect(await on(a, () => a.database.outbox.count())).toBe(1)
    await sync(a)
    expect(server.records('alice')[0]?.data.name).toBe('two')
  })

  it('joins a call to the round already running', async () => {
    const a = await newDevice()
    await on(a, () => answer('cat'))
    const [first, second] = await on(a, () =>
      Promise.all([a.engine.syncOnce(), a.engine.syncOnce()]),
    )
    expect(second).toBe(first)
    expect(a.backend.pushes).toHaveLength(1)
  })

  it('returns an unexpected failure instead of throwing it', async () => {
    const a = await newDevice()
    await on(a, () => answer('cat'))
    a.backend.push = () => Promise.reject(new Error('boom'))
    expect(await sync(a)).toMatchObject({ status: 'error', error: new Error('boom') })
    expect(await on(a, () => a.database.outbox.count())).toBe(2)
  })

  it('leaves out a record that fails its checks, and takes the rest', async () => {
    const a = await newDevice()
    server.put('alice', {
      kind: 'card',
      key: 'broken:en-th',
      updatedAt: 1,
      deleted: false,
      data: { id: 'broken:en-th' },
    })
    server.put('alice', {
      kind: 'ignoredWord',
      key: 'dog',
      updatedAt: 1,
      deleted: false,
      data: { wordId: 'dog', ignoredAt: 1 },
    })
    expect((await sync(a)).status).toBe('ok')
    expect((await snapshot(a)).cards).toEqual([])
    expect((await snapshot(a)).ignored).toHaveLength(1)
  })

  it('takes progress for words this device has no data for, as if they were any others', async () => {
    // A device with an optional local data pack studies its words; the other has no such pack.
    // The engine knows no vocabulary: those records are valid, kept, and not counted as problems.
    const [a, b] = [await newDevice(), await newDevice()]
    await on(a, async () => {
      await answer('extra-0001')
      await answer('extra-0002', Rating.Again)
      await deckRepo.createDeck({ name: 'Mixed', wordIds: ['cat', 'extra-0001'] })
      await wordEditRepo.put({ wordId: 'extra-0001', thai: 'ก', updatedAt: Date.now() })
      await ignoredRepo.ignore(['extra-0002'])
    })
    expect((await sync(a)).status).toBe('ok')
    const received = await sync(b)
    expect(received).toMatchObject({ status: 'ok', pushed: 0 })
    expect(received.error).toBeUndefined()
    // 2 cards, 2 logs, a deck, an edit and an ignored word; the settings record is the device's own.
    expect(received.pulled).toBeGreaterThanOrEqual(7)
    const held = await snapshot(b)
    expect(held).toEqual(await snapshot(a))
    expect(held.cards).toHaveLength(2)
    expect(held.logs).toHaveLength(2)
    expect(held.ignored).toHaveLength(1)
    // Nothing is sent back, and a later round changes nothing.
    await settle(a, b)
    const again = await sync(b)
    expect(again).toMatchObject({ status: 'ok', pulled: 0, pushed: 0 })
    expect(await snapshot(b)).toEqual(held)
  })

  it('agree when both write in the same millisecond', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    for (const [device, thai] of [
      [a, 'ก'],
      [b, 'ข'],
    ] as const) {
      await on(device, () => wordEditRepo.put({ wordId: 'cat', thai, updatedAt: START }))
    }
    await settle(a, b)
    expect(await snapshot(b)).toEqual(await snapshot(a))
    expect((await snapshot(a)).edits).toHaveLength(1)
  })
})

describe('accounts', () => {
  it('never shows one user another user’s records', async () => {
    const alice = await newDevice('alice')
    const bob = await newDevice('bob')
    await on(alice, () => answer('cat'))
    await on(bob, () => answer('dog'))
    await sync(alice)
    await sync(bob)
    await sync(alice)
    expect((await snapshot(bob)).cards.join()).not.toContain('cat')
    expect((await snapshot(alice)).cards.join()).not.toContain('dog')
    expect(
      server
        .records('bob')
        .map((record) => record.key)
        .join(),
    ).not.toContain('cat')
  })

  it('refuses to sync one account’s data into another', async () => {
    const a = await newDevice('alice')
    await on(a, () => answer('cat'))
    await sync(a)
    const other = server.client('bob')
    const engine = createSyncEngine({ backend: other, userId: 'bob' })
    expect(await on(a, () => engine.syncOnce())).toEqual({
      status: 'other-account',
      pulled: 0,
      pushed: 0,
    })
    expect(server.records('bob')).toEqual([])
  })

  it('does not link a device until the server has accepted the session', async () => {
    const a = await newDevice()
    a.backend.offline = true
    await sync(a)
    expect(await on(a, () => syncStateRepo.isSignedIn())).toBe(false)
    expect(await on(a, () => a.database.syncState.count())).toBe(0)
  })
})

describe('first sign-in on a device with data', () => {
  it('merges both sides and loses nothing', async () => {
    const a = await newDevice()
    await on(a, async () => {
      await answer('cat')
      await deckRepo.createDeck({ name: 'A' })
      await ignoredRepo.ignore(['shared'])
      await settingsRepo.update({ newCardsPerDay: 7 })
    })
    await sync(a)

    const b = await newDevice()
    await on(b, async () => {
      await answer('dog')
      await deckRepo.createDeck({ name: 'B' })
      // Undone before ever signing in: no reason to delete it from the account.
      await ignoredRepo.ignore(['shared'])
      await ignoredRepo.unignore(['shared'])
      await wordEditRepo.put({ wordId: 'dog', thai: 'ก', updatedAt: Date.now() })
    })
    await settle(b, a)

    const merged = await snapshot(a)
    expect(await snapshot(b)).toEqual(merged)
    expect(merged.cards).toHaveLength(2)
    expect(merged.logs).toHaveLength(2)
    expect(merged.decks).toHaveLength(2)
    expect(merged.edits).toHaveLength(1)
    expect(merged.ignored).toHaveLength(1)
    // B never changed a synced setting, so A's stands.
    expect((await on(b, () => settingsRepo.get())).newCardsPerDay).toBe(7)
  })
})

describe('first sign-in after things were deleted in the account', () => {
  /** A device with data of its own that has never signed in. */
  async function loner() {
    const device = await newDevice()
    await on(device, async () => {
      await answer('cat')
      await answer('only-here')
      await ignoredRepo.ignore(['dog'])
    })
    return device
  }

  it('keeps what the device had, although the account was reset since', async () => {
    const b = await loner()
    const a = await newDevice()
    await on(a, () => answer('cat', Rating.Easy))
    await sync(a)
    await on(a, () => resetProgress())
    await sync(a)

    await settle(b, a)
    expect((await snapshot(b)).cards).toHaveLength(2)
    expect((await snapshot(b)).logs).toHaveLength(2)
    expect(await snapshot(a)).toEqual(await snapshot(b))
  })

  it('keeps it even after everything in the account was deleted', async () => {
    const b = await loner()
    const a = await newDevice()
    await on(a, async () => {
      await ignoredRepo.ignore(['dog'])
      await answer('cow')
    })
    await sync(a)
    await on(a, () => deleteAllData())
    await sync(a)

    await settle(b, a)
    const merged = await snapshot(a)
    expect(await snapshot(b)).toEqual(merged)
    expect(merged.cards).toHaveLength(2)
    expect(merged.ignored).toHaveLength(1)
    expect(merged.cards.join()).not.toContain('cow')
  })

  it('keeps a word the account had stopped ignoring', async () => {
    const b = await loner()
    const a = await newDevice()
    await on(a, () => ignoredRepo.ignore(['dog']))
    await sync(a)
    await on(a, () => ignoredRepo.unignore(['dog']))
    await sync(a)

    await settle(b, a)
    expect((await snapshot(a)).ignored).toHaveLength(1)
    expect(await snapshot(b)).toEqual(await snapshot(a))
  })

  it('leaves the device untouched if the first download is interrupted', async () => {
    const a = await newDevice()
    await on(a, () => ignoredRepo.ignore(Array.from({ length: 120 }, (_, i) => `w${String(i)}`)))
    await sync(a)
    const b = await loner()
    const before = await snapshot(b)
    b.backend.cutPull = 2
    expect(await sync(b)).toEqual({ status: 'offline', pulled: 0, pushed: 0 })
    expect(await snapshot(b)).toEqual(before)
    expect(await on(b, () => b.database.syncState.count())).toBe(0)
    await settle(b, a)
    expect((await snapshot(b)).ignored).toHaveLength(121)
  })
})

describe('deletions reach the other device', () => {
  async function filled() {
    const [a, b] = [await newDevice(), await newDevice()]
    const deck = await on(a, async () => {
      await answer('cat')
      await wordEditRepo.put({ wordId: 'cat', thai: 'ก', updatedAt: Date.now() })
      await ignoredRepo.ignore(['dog'])
      return deckRepo.createDeck({ name: 'Mine' })
    })
    await settle(a, b)
    return { a, b, deck }
  }

  it('a deck, an edit and an ignored word', async () => {
    const { a, b, deck } = await filled()
    await on(a, async () => {
      await deckRepo.deleteDeck(deck.id)
      await wordEditRepo.remove('cat')
      await ignoredRepo.unignore(['dog'])
    })
    await settle(a, b)
    expect(await snapshot(b)).toMatchObject({ decks: [], edits: [], ignored: [] })
    expect((await snapshot(b)).cards).toHaveLength(1)
  })

  it('an undone answer', async () => {
    const { a, b } = await filled()
    const undo = await on(a, () => answer('cow'))
    await settle(a, b)
    await on(a, () => reviewRepo.undoReview(undo))
    await settle(a, b)
    expect((await snapshot(b)).cards).toHaveLength(1)
    expect((await snapshot(b)).logs).toHaveLength(1)
  })

  it('a reset, including progress the resetting device had never seen', async () => {
    const { a, b } = await filled()
    b.backend.offline = true
    await on(b, () => answer('unseen-offline'))
    const c = await newDevice()
    await settle(a, c)
    await on(c, () => answer('unseen-uploaded'))
    await sync(c)

    await on(a, () => resetProgress())
    await sync(a)
    b.backend.offline = false
    await settle(a, b, c)
    for (const device of [a, b, c]) {
      expect(await snapshot(device)).toMatchObject({ cards: [], logs: [] })
    }
    expect((await snapshot(b)).decks).toHaveLength(1)
    expect(server.records('alice').filter((r) => !r.deleted && r.kind === 'card')).toEqual([])
  })

  it('study after a reset survives it, on every device', async () => {
    const { a, b } = await filled()
    await on(a, () => resetProgress())
    await on(a, () => answer('cat'))
    await settle(a, b)
    expect((await snapshot(b)).logs).toHaveLength(1)
    expect(await snapshot(b)).toEqual(await snapshot(a))
  })

  it('delete all my data', async () => {
    const { a, b } = await filled()
    await on(a, () => settingsRepo.update({ newCardsPerDay: 7 }))
    await settle(a, b)
    await on(a, () => deleteAllData())
    await settle(a, b)
    expect(await snapshot(b)).toMatchObject({
      cards: [],
      logs: [],
      decks: [],
      edits: [],
      ignored: [],
    })
    expect((await on(b, () => settingsRepo.get())).newCardsPerDay).toBe(20)
    expect(server.records('alice').filter((r) => !r.deleted && r.kind !== 'settings')).toEqual([])
  })
})

describe('restore while signed in', () => {
  it('merges: brings back what was deleted and keeps what is newer', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    const deck = await on(a, async () => {
      await answer('cat')
      await ignoredRepo.ignore(['dog'])
      return deckRepo.createDeck({ name: 'Old name' })
    })
    await settle(a, b)
    const backup = await on(a, () => backupRepo.exportBackup(Date.now()))

    await on(a, async () => {
      await resetProgress()
      await deckRepo.updateDeck(deck.id, { name: 'New name' })
      await ignoredRepo.unignore(['dog'])
      await answer('cow')
    })
    await settle(a, b)

    expect(await on(a, () => backupRepo.restoreBackup(backup))).toBe('merged')
    await settle(a, b)
    const after = await snapshot(b)
    expect(await snapshot(a)).toEqual(after)
    expect(after.cards).toHaveLength(2)
    expect(after.logs).toHaveLength(2)
    expect(after.ignored).toHaveLength(1)
    expect(after.decks.join()).toContain('New name')
  })

  it('does not double the logs it already has', async () => {
    const a = await newDevice()
    await on(a, () => answer('cat'))
    await sync(a)
    const backup = await on(a, () => backupRepo.exportBackup(Date.now()))
    await on(a, () => backupRepo.restoreBackup(backup))
    await on(a, () => backupRepo.restoreBackup(backup))
    expect((await snapshot(a)).logs).toHaveLength(1)
  })
})

/** A small seeded generator, so that a failing run can be repeated. */
function generator(seed: number) {
  let state = seed
  return (below: number) => (state = (state * 48271) % 2147483647) % below
}

const GRADES: Grade[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]

async function randomChange(random: (below: number) => number) {
  const word = `w${String(random(6))}`
  const decks = await deckRepo.getAllDecks()
  const deck = decks[random(Math.max(decks.length, 1))]
  switch (random(14)) {
    case 0:
    case 1:
    case 2:
      await answer(word, GRADES[random(GRADES.length)] ?? Rating.Good)
      return
    case 3:
      await reviewRepo.undoReview(await answer(word))
      return
    case 4:
      await deckRepo.createDeck({ name: `deck ${String(random(100))}`, wordIds: [word] })
      return
    case 5:
      if (deck) await deckRepo.addWords(deck.id, [word])
      return
    case 6:
      if (deck) await deckRepo.deleteDeck(deck.id)
      return
    case 7:
      await ignoredRepo.ignore([word])
      return
    case 8:
      await ignoredRepo.unignore([word])
      return
    case 9:
      await wordEditRepo.put({ wordId: word, thai: `t${String(random(9))}`, updatedAt: Date.now() })
      return
    case 10:
      await wordEditRepo.remove(word)
      return
    case 11:
      await settingsRepo.update({ newCardsPerDay: 1 + random(30) })
      return
    case 12:
      if (random(3) === 0) await resetProgress()
      return
    default:
      if (random(6) === 0) await deleteAllData()
  }
}

describe('random changes on two devices, with time offline', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))(
    'converge (seed %i)',
    async (seed) => {
      const random = generator(seed)
      // One clock runs a little fast and one a little slow.
      const first = await newDevice('alice', 90_000)
      const second = await newDevice('alice', -90_000)
      const devices = [first, second]
      // Odd seeds sign in at the start; even ones at some point, with data already.
      if (seed % 2 === 1) await settle(...devices)
      for (let step = 0; step < 80; step++) {
        const device = random(2) === 0 ? first : second
        const event = random(10)
        if (event === 0) device.backend.offline = !device.backend.offline
        else if (event === 1) device.backend.cutPush = 1
        else if (event <= 3) await sync(device)
        else await on(device, () => randomChange(random))
      }
      for (const device of devices) {
        device.backend.offline = false
        device.backend.cutPush = 0
      }
      await settle(...devices)

      expect(await snapshot(second)).toEqual(await snapshot(first))
      // A new device that reads the account gets the same again.
      const third = await newDevice()
      await sync(third)
      expect(await snapshot(third)).toEqual(await snapshot(first))
    },
    30_000,
  )
})

describe('a long history', () => {
  it('uploads and downloads 12,000 reviews in batches', async () => {
    server = createFakeServer()
    const [a, b] = [await newDevice(), await newDevice()]
    await on(a, () =>
      a.database.reviewLogs.bulkAdd(
        Array.from({ length: 12_000 }, (_, i) => ({
          cardId: `w${String(i % 500)}:en-th`,
          syncId: `w${String(i % 500)}:en-th@${String(i)}`,
          reviewedAt: i,
          rating: Rating.Good,
          state: State.Review,
          due: i,
          stability: 1,
          difficulty: 1,
          elapsed_days: 0,
          last_elapsed_days: 0,
          scheduled_days: 1,
          learning_steps: 0,
        })),
      ),
    )
    const up = await sync(a)
    expect(up).toMatchObject({ status: 'ok', pushed: 12_000 })
    expect(Math.max(...a.backend.pushes.map((batch) => batch.length))).toBe(PUSH_BATCH)
    expect(a.backend.pushes).toHaveLength(24)
    expect(await sync(b)).toMatchObject({ status: 'ok', pulled: 12_000, pushed: 0 })
    expect(await on(b, () => b.database.reviewLogs.count())).toBe(12_000)
  }, 60_000)
})

describe('a device whose clock runs fast', () => {
  const FAST = 10 * 60_000
  const fast = async () => {
    const device = await newDevice('alice', FAST)
    device.backend.clockSkew = FAST
    return device
  }
  const latest = () => Math.max(...server.records('alice').map((record) => record.updatedAt))

  it('uploads nothing dated later than the server’s time and a minute', async () => {
    const a = await fast()
    await on(a, async () => {
      await answer('cat')
      await deckRepo.createDeck({ name: 'Mine' })
      await ignoredRepo.ignore(['dog'])
      await settingsRepo.update({ newCardsPerDay: 7 })
    })
    expect((await sync(a)).status).toBe('ok')
    expect(latest()).toBeLessThanOrEqual(time + MAX_AHEAD_MS)
    expect(server.records('alice').length).toBeGreaterThan(4)
  })

  it('changes its own copies too, so nothing is sent twice', async () => {
    const a = await fast()
    await on(a, async () => {
      await answer('cat')
      await ignoredRepo.ignore(['dog'])
    })
    await sync(a)
    expect(await sync(a)).toMatchObject({ status: 'ok', pushed: 0 })
    expect(await on(a, () => a.database.outbox.count())).toBe(0)
    const [card] = await on(a, () => a.database.cards.toArray())
    expect(card?.updatedAt).toBeLessThanOrEqual(time + MAX_AHEAD_MS)
    const [log] = await on(a, () => a.database.reviewLogs.toArray())
    expect(log?.updatedAt).toBeLessThanOrEqual(time + MAX_AHEAD_MS)
  })

  it('keeps study done after a reset after it', async () => {
    const [a, b] = [await fast(), await newDevice()]
    await on(a, () => answer('cat'))
    await settle(a, b)
    await on(a, async () => {
      await resetProgress()
      await answer('dog')
    })
    await settle(a, b)
    expect((await snapshot(b)).cards).toHaveLength(1)
    expect(await snapshot(b)).toEqual(await snapshot(a))
  })

  it('lets a later change from a device with a good clock win, a minute on', async () => {
    const [a, b] = [await fast(), await newDevice()]
    await on(a, () => deckRepo.createDeck({ name: 'Old' }))
    await settle(a, b)
    time += 2 * 60_000
    const [deck] = await on(b, () => deckRepo.getAllDecks())
    await on(b, () => deckRepo.updateDeck(deck?.id ?? '', { name: 'New' }))
    await settle(b, a)
    expect((await on(a, () => deckRepo.getAllDecks())).map((d) => d.name)).toEqual(['New'])
  })
})

describe('a large page', () => {
  it('is applied in pieces, with the cursor moved only by the last', async () => {
    server = createFakeServer()
    const [a, b] = [await newDevice(), await newDevice()]
    await on(b, () => answer('mine'))
    await sync(b)
    const words = Array.from({ length: APPLY_CHUNK * 2 + 5 }, (_, i) => `w${String(i)}`)
    await on(a, () => ignoredRepo.ignore(words))
    await sync(a)

    const applied = vi.spyOn(syncRepo, 'applyRemote')
    expect(await sync(b)).toMatchObject({ status: 'ok' })
    expect(applied.mock.calls.map(([records]) => records.length)).toEqual([200, 200, 7]) // with b's own card and log
    expect(applied.mock.calls.map(([, cursor]) => cursor === null)).toEqual([true, true, false])
    expect(await on(b, () => b.database.ignoredWords.count())).toBe(words.length)
    applied.mockRestore()
  })
})
