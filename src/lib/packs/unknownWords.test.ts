/**
 * Progress rows for words that are not loaded: what a device holds after it
 * synced, or restored a backup, from a device that has an optional data pack
 * it does not have itself.
 *
 * Every check compares the same data with and without those rows. Rows for
 * words that are not loaded must neither crash anything nor change what the
 * app shows about the words it does have; only history (what was reviewed, and
 * when) may include them.
 */
import { Rating, State } from 'ts-fsrs'
import { getDeckCounts } from '../decks/deckCounts.ts'
import { BUILT_IN_DECKS, builtInDecksFor } from '../decks/builtInDecks.ts'
import { getDeckWordIds } from '../decks/deckWordIds.ts'
import { buildQueue } from '../queue/buildQueue.ts'
import { getTodaySummary } from '../queue/todaySummary.ts'
import { newStoredCard, rate, schedulerConfig } from '../scheduler/scheduler.ts'
import { buildStats } from '../stats/overview.ts'
import { createLoadedTranslations } from '../translations/validateTranslations.ts'
import { mergePacks } from '../vocab/mergePacks.ts'
import { makeEntries, makeVocab } from '../vocab/testFixtures.ts'
import type { StoredCard } from '../../types/card.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import type { Settings } from '../../types/settings.ts'
import { makePack } from './testFixtures.ts'

const NOW = new Date(2026, 2, 5, 12).getTime()
const CONFIG = schedulerConfig({ desiredRetention: 0.9 }, false)
const SETTINGS: Pick<Settings, 'newCardsPerDay' | 'maxReviewsPerDay' | 'directions'> = {
  newCardsPerDay: 20,
  maxReviewsPerDay: 200,
  directions: ['en-th'],
}

const base = makeVocab(makeEntries('3000', 'A1', 3))
const pack = makePack('extra', 3)
/** Both sides: the vocabulary of the device that has the pack, and of the one that has not. */
const withPack = mergePacks(base, [pack])
const translations = createLoadedTranslations({
  ...Object.fromEntries(base.entries.map((entry) => [entry.id, { thai: 'ก', verified: false }])),
  ...pack.translations,
})

/** A word answered once at `at`: its card, and the log row the app would write. */
function answered(wordId: string, at: number) {
  const { card, log } = rate(newStoredCard(wordId, 'en-th', at), Rating.Good, at, CONFIG)
  return { card, log: { ...log, id: 0 } satisfies ReviewLogEntry }
}

const known = [answered('3000-A1-0', NOW - 60_000), answered('3000-A1-1', NOW - 120_000)]
const unknown = [answered('extra-0001', NOW - 30_000), answered('extra-0002', NOW - 90_000)]

const cardsOf = (rows: typeof known): StoredCard[] => rows.map((row) => row.card)
const logsOf = (rows: typeof known): ReviewLogEntry[] => rows.map((row) => row.log)

const stats = (vocab: typeof base, rows: typeof known) =>
  buildStats({
    history: {
      recent: logsOf(rows),
      times: logsOf(rows).map((log) => log.reviewedAt),
      older: { passed: 0, total: 0 },
    },
    cards: cardsOf(rows),
    vocab,
    sources: { translations, edits: new Map() },
    ignored: new Set(),
    directions: SETTINGS.directions,
    decks: builtInDecksFor(vocab),
    now: NOW,
  })

describe('statistics with rows for words that are not loaded', () => {
  const without = stats(base, known)
  const withRows = stats(base, [...known, ...unknown])

  it('does not throw, and the current state ignores those words', () => {
    expect(withRows.states).toEqual(without.states)
    expect(withRows.forecast).toEqual(without.forecast)
    expect(withRows.decks).toEqual(without.decks)
    expect(withRows.awaiting).toBe(without.awaiting)
  })

  it('still counts them in the history, which is about what was done', () => {
    expect(without.today.cards).toBe(2)
    expect(withRows.today.cards).toBe(4)
    expect(withRows.today.answers.good).toBe(4)
    expect(withRows.streaks.current).toBe(without.streaks.current)
  })

  it('counts them in the current state once the pack is loaded', () => {
    const loaded = stats(withPack, [...known, ...unknown])
    const started = (s: typeof loaded) => s.states.learning + s.states.young + s.states.mature
    expect(started(loaded)).toBe(started(without) + 2)
    expect(loaded.states.new).toBe(without.states.new + 1) // 3 pack words, 2 started
  })
})

describe('the review queue with rows for words that are not loaded', () => {
  const deck = BUILT_IN_DECKS[0]
  if (deck === undefined) throw new Error('no deck')
  const queue = (rows: typeof known, vocab = base) =>
    buildQueue({
      deckWordIds: getDeckWordIds(deck, vocab),
      vocab,
      cards: cardsOf(rows),
      translations,
      settings: SETTINGS,
      todayLogs: logsOf(rows),
      now: NOW + 3_600_000,
    })

  it('serves exactly what it would without them, and counts no error', () => {
    const a = queue(known)
    const b = queue([...known, ...unknown])
    expect(b.items).toEqual(a.items)
    expect(b.counts).toEqual(a.counts)
    expect(b.items.every((item) => base.byId.has(item.wordId))).toBe(true)
  })

  it('serves their cards from a deck that has them, once the pack is there', () => {
    const packDeck = builtInDecksFor(withPack).at(-1)
    if (packDeck === undefined) throw new Error('no pack deck')
    const result = buildQueue({
      deckWordIds: getDeckWordIds(packDeck, withPack),
      vocab: withPack,
      cards: cardsOf([...known, ...unknown]),
      translations,
      settings: SETTINGS,
      todayLogs: [],
      now: NOW + 3_600_000,
    })
    expect(result.items.map((item) => item.wordId).sort()).toEqual([
      'extra-0001',
      'extra-0002',
      'extra-0003',
    ])
  })

  it('does not serve a custom deck’s word that is not loaded', () => {
    const custom = {
      id: 'mine',
      name: 'Mine',
      description: '',
      wordIds: ['3000-A1-0', 'extra-0001', 'nowhere-9'],
      createdAt: 0,
      updatedAt: 0,
    }
    expect(getDeckWordIds(custom, base)).toEqual(['3000-A1-0'])
    expect(getDeckWordIds(custom, withPack)).toEqual(['3000-A1-0', 'extra-0001'])
  })
})

describe('the Home numbers with rows for words that are not loaded', () => {
  const later = NOW + 86_400_000 // everything started is due by then

  it('do not count their cards as reviews due, which no screen could serve', () => {
    const only = getTodaySummary({
      cards: cardsOf(known),
      settings: SETTINGS,
      todayLogs: [],
      now: later,
    })
    const all = [...cardsOf(known), ...cardsOf(unknown)]
    const summary = getTodaySummary({
      cards: all,
      settings: SETTINGS,
      todayLogs: [],
      now: later,
      isLoaded: (wordId) => base.byId.has(wordId),
    })
    expect(summary).toEqual(only)
    expect(
      getTodaySummary({
        cards: all,
        settings: SETTINGS,
        todayLogs: [],
        now: later,
        isLoaded: (wordId) => withPack.byId.has(wordId),
      }).reviewsDue,
    ).toBe(only.reviewsDue + 2)
  })

  it('still count today’s new cards against the daily limit, on every device', () => {
    const summary = getTodaySummary({
      cards: cardsOf(known),
      settings: SETTINGS,
      todayLogs: logsOf([...known, ...unknown]),
      now: NOW,
      isLoaded: (wordId) => base.byId.has(wordId),
    })
    expect(summary.newLeft).toBe(SETTINGS.newCardsPerDay - 4)
    expect(summary.studied).toBe(4)
  })

  it('give the same per-deck counts', () => {
    const ids = base.entries.map((entry) => entry.id)
    const counts = (rows: typeof known) =>
      getDeckCounts(ids, cardsOf(rows), 'en-th', NOW + 86_400_000)
    expect(counts([...known, ...unknown])).toEqual(counts(known))
  })

  it('see a card that is New in the database as new', () => {
    const fresh = newStoredCard('extra-0003', 'en-th', NOW)
    expect(fresh.state).toBe(State.New)
    const summary = getTodaySummary({
      cards: [fresh],
      settings: SETTINGS,
      todayLogs: [],
      now: later,
      isLoaded: () => false,
    })
    expect(summary.reviewsDue).toBe(0)
  })
})
