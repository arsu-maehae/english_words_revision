import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import { newStoredCard } from '../scheduler/scheduler.ts'
import { getDailyUsage } from './dailyUsage.ts'
import { getTodaySummary } from './todaySummary.ts'

const MIN = 60_000
const HOUR = 60 * MIN
const local = (y: number, month: number, d: number, h = 0, min = 0) =>
  new Date(y, month - 1, d, h, min).getTime()
const NOW = local(2026, 3, 10, 12, 0)
const DAY_START = local(2026, 3, 10, 4, 0)
const SETTINGS = { newCardsPerDay: 20, maxReviewsPerDay: 200, directions: ['en-th'] as Direction[] }

const card = (
  id: string,
  state: State,
  due: number,
  direction: Direction = 'en-th',
): StoredCard => ({
  ...newStoredCard(id, direction, NOW),
  state,
  due,
})
const log = (id: string, state: State, reviewedAt: number) => ({
  cardId: `${id}:en-th`,
  state,
  reviewedAt,
})

describe('getDailyUsage', () => {
  it('counts introduced cards, reviews and answers since 04:00 only', () => {
    const usage = getDailyUsage(
      [
        log('old', State.New, DAY_START - 1),
        log('a', State.New, DAY_START),
        log('a', State.Learning, DAY_START + HOUR),
        log('b', State.Review, DAY_START + 2 * HOUR),
        log('c', State.Review, DAY_START + 3 * HOUR),
        log('d', State.Relearning, DAY_START + 4 * HOUR),
      ],
      NOW,
    )
    expect([...usage.introducedCards]).toEqual(['a:en-th'])
    expect(usage.reviewsDone).toBe(2)
    expect([...usage.studiedCards]).toEqual(['a:en-th', 'b:en-th', 'c:en-th', 'd:en-th'])
  })

  it('sums today’s durations, treating a row without one as 0', () => {
    const usage = getDailyUsage(
      [
        { ...log('old', State.New, DAY_START - 1), durationMs: 9000 },
        { ...log('a', State.New, DAY_START), durationMs: 4000 },
        log('b', State.Review, DAY_START + HOUR),
        { ...log('a', State.Learning, DAY_START + 2 * HOUR), durationMs: 2500 },
      ],
      NOW,
    )
    expect(usage.timeMs).toBe(6500)
  })
})

describe('getTodaySummary', () => {
  it('on a fresh install: the whole budget is left, nothing is due or studied', () => {
    expect(getTodaySummary({ cards: [], settings: SETTINGS, todayLogs: [], now: NOW })).toEqual({
      newLeft: 20,
      reviewsDue: 0,
      studied: 0,
    })
  })

  it('new left drops as cards are introduced, to 0 and never below', () => {
    const logs = (n: number) =>
      Array.from({ length: n }, (_, i) => log(`w${String(i)}`, State.New, DAY_START + i * MIN))
    const at = (n: number) =>
      getTodaySummary({ cards: [], settings: SETTINGS, todayLogs: logs(n), now: NOW })
    expect(at(5)).toMatchObject({ newLeft: 15, studied: 5 })
    expect(at(20)).toMatchObject({ newLeft: 0, studied: 20 })
    expect(at(25).newLeft).toBe(0)
  })

  it('reviews due: learning due now plus review cards due before the next 04:00, in every deck', () => {
    const cards = [
      card('a', State.Review, NOW - 3 * HOUR),
      card('b', State.Review, NOW + 5 * HOUR), // later today
      card('c', State.Review, local(2026, 3, 11, 4, 0)), // tomorrow
      card('d', State.Learning, NOW - MIN),
      card('e', State.Learning, NOW + MIN), // not yet
      card('f', State.Review, NOW - HOUR, 'th-en'), // direction off
    ]
    expect(getTodaySummary({ cards, settings: SETTINGS, todayLogs: [], now: NOW }).reviewsDue).toBe(
      3,
    )
  })

  it('reviews due respects what is left of the review limit; learning is never limited', () => {
    const cards = [0, 1, 2, 3].map((i) => card(`r${String(i)}`, State.Review, NOW - HOUR))
    cards.push(card('l', State.Learning, NOW - MIN))
    const settings = { ...SETTINGS, maxReviewsPerDay: 3 }
    const todayLogs = [log('x', State.Review, DAY_START + HOUR)]
    expect(getTodaySummary({ cards, settings, todayLogs, now: NOW }).reviewsDue).toBe(1 + 2)
  })

  it('studied counts each card once, and ignores yesterday’s study day', () => {
    const todayLogs = [
      log('a', State.New, DAY_START - HOUR),
      log('a', State.New, DAY_START + HOUR),
      log('a', State.Learning, DAY_START + HOUR + MIN),
      log('b', State.Review, DAY_START + 2 * HOUR),
    ]
    expect(getTodaySummary({ cards: [], settings: SETTINGS, todayLogs, now: NOW }).studied).toBe(2)
  })
})

describe('getTodaySummary with words that are not loaded', () => {
  const cards = [
    card('here', State.Review, NOW - HOUR),
    card('here2', State.Learning, NOW - MIN),
    card('gone', State.Review, NOW - HOUR),
    card('gone2', State.Learning, NOW - MIN),
  ]
  const isLoaded = (wordId: string) => wordId.startsWith('here')

  it('does not count their due cards, which no screen could serve', () => {
    const base = { settings: SETTINGS, todayLogs: [], now: NOW }
    expect(getTodaySummary({ ...base, cards }).reviewsDue).toBe(4)
    expect(getTodaySummary({ ...base, cards, isLoaded }).reviewsDue).toBe(2)
    expect(getTodaySummary({ ...base, cards: cards.slice(0, 2) })).toEqual(
      getTodaySummary({ ...base, cards, isLoaded }),
    )
  })

  it('still counts what was studied today, whatever the word: it is history', () => {
    const todayLogs = [
      log('here', State.New, DAY_START + HOUR),
      log('gone', State.New, DAY_START + 2 * HOUR),
    ]
    const summary = getTodaySummary({ cards, settings: SETTINGS, todayLogs, now: NOW, isLoaded })
    expect(summary.studied).toBe(2)
    expect(summary.newLeft).toBe(SETTINGS.newCardsPerDay - 2)
  })
})
