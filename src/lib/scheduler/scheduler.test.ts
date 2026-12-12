import { State } from 'ts-fsrs'
import { fromStoredCard } from '../../db/mappers.ts'
import type { StoredCard } from '../../types/card.ts'
import {
  capReviewDuration,
  GRADES,
  newStoredCard,
  previewIntervals,
  Rating,
  rate,
  schedulerConfig,
  type SchedulerConfig,
} from './scheduler.ts'

const MIN = 60_000
const DAY = 86_400_000
const NOW = new Date('2026-03-01T09:00:00.000Z').getTime()
/** Deterministic: fuzz off, default retention. */
const CONFIG: SchedulerConfig = { desiredRetention: 0.9, enableFuzz: false }

const fresh = () => newStoredCard('3000-test-n', 'en-th', NOW)

/** Answer a card with each rating in turn, each time at the moment it falls due. */
function study(ratings: (typeof GRADES)[number][]): { card: StoredCard; at: number } {
  let card = fresh()
  let at = NOW
  for (const rating of ratings) {
    card = rate(card, rating, at, CONFIG).card
    at = card.due
  }
  return { card, at }
}

describe('newStoredCard', () => {
  it('is a New card due now, with the right id and no last_review', () => {
    const card = newStoredCard('3000-test-n', 'th-en', NOW)
    expect(card).toMatchObject({
      id: '3000-test-n:th-en',
      wordId: '3000-test-n',
      direction: 'th-en',
      state: State.New,
      due: NOW,
      reps: 0,
      lapses: 0,
    })
    expect('last_review' in card).toBe(false)
  })
})

describe('schedulerConfig', () => {
  it('takes retention from settings, with fuzz on unless told otherwise', () => {
    expect(schedulerConfig({ desiredRetention: 0.85 })).toEqual({
      desiredRetention: 0.85,
      enableFuzz: true,
    })
    expect(schedulerConfig({ desiredRetention: 0.95 }, false)).toEqual({
      desiredRetention: 0.95,
      enableFuzz: false,
    })
  })
})

describe('previewIntervals', () => {
  it('for a new card: Again 1m, Hard 6m, Good 10m, Easy 8d (default learning steps)', () => {
    const due = previewIntervals(fresh(), NOW, CONFIG)
    expect(due[Rating.Again] - NOW).toBe(1 * MIN)
    expect(due[Rating.Hard] - NOW).toBe(6 * MIN)
    expect(due[Rating.Good] - NOW).toBe(10 * MIN)
    expect(due[Rating.Easy] - NOW).toBe(8 * DAY)
  })

  it('does not change the card', () => {
    const card = fresh()
    const copy = structuredClone(card)
    previewIntervals(card, NOW, CONFIG)
    expect(card).toEqual(copy)
  })

  it('for a mature review card: Again < Hard < Good < Easy, Again being a short relearning step', () => {
    const { card, at } = study([Rating.Good, Rating.Good, Rating.Good])
    expect(card.state).toBe(State.Review)
    const due = previewIntervals(card, at, CONFIG)
    expect(due[Rating.Again] - at).toBe(10 * MIN)
    expect(due[Rating.Hard]).toBeGreaterThan(due[Rating.Again])
    expect(due[Rating.Good]).toBeGreaterThan(due[Rating.Hard])
    expect(due[Rating.Easy]).toBeGreaterThan(due[Rating.Good])
    expect(due[Rating.Good] - at).toBeGreaterThan(DAY)
  })

  it('matches what rate() then does for every rating', () => {
    const { card, at } = study([Rating.Good, Rating.Good])
    const due = previewIntervals(card, at, CONFIG)
    for (const grade of GRADES) {
      expect(rate(card, grade, at, CONFIG).card.due).toBe(due[grade])
    }
  })

  it('a higher desired retention gives shorter intervals', () => {
    const { card, at } = study([Rating.Good, Rating.Good, Rating.Good])
    const relaxed = previewIntervals(card, at, { ...CONFIG, desiredRetention: 0.8 })
    const strict = previewIntervals(card, at, { ...CONFIG, desiredRetention: 0.95 })
    expect(strict[Rating.Good]).toBeLessThan(relaxed[Rating.Good])
  })

  it('is deterministic with fuzz off', () => {
    const { card, at } = study([Rating.Good, Rating.Good, Rating.Good])
    expect(previewIntervals(card, at, CONFIG)).toEqual(previewIntervals(card, at, CONFIG))
  })

  it('with fuzz on, stays within a few percent of the un-fuzzed interval', () => {
    const { card, at } = study([Rating.Good, Rating.Good, Rating.Good, Rating.Good])
    const plain = previewIntervals(card, at, CONFIG)[Rating.Good] - at
    const fuzzed = previewIntervals(card, at, { ...CONFIG, enableFuzz: true })[Rating.Good] - at
    expect(fuzzed).toBeGreaterThan(plain * 0.85)
    expect(fuzzed).toBeLessThan(plain * 1.15)
  })
})

describe('rate', () => {
  it('Good on a new card moves it to Learning, due in 10 minutes', () => {
    const { card } = rate(fresh(), Rating.Good, NOW, CONFIG)
    expect(card).toMatchObject({
      id: '3000-test-n:en-th',
      wordId: '3000-test-n',
      direction: 'en-th',
      state: State.Learning,
      due: NOW + 10 * MIN,
      last_review: NOW,
      reps: 1,
      lapses: 0,
    })
  })

  it('Easy on a new card graduates it straight to Review', () => {
    const { card } = rate(fresh(), Rating.Easy, NOW, CONFIG)
    expect(card.state).toBe(State.Review)
    expect(card.due - NOW).toBe(8 * DAY)
    expect(card.scheduled_days).toBe(8)
  })

  it('Again on a new card keeps it learning, due in 1 minute', () => {
    const { card } = rate(fresh(), Rating.Again, NOW, CONFIG)
    expect(card.state).toBe(State.Learning)
    expect(card.due).toBe(NOW + MIN)
  })

  it('Good twice graduates a card: Learning, then Review with a day-scale interval', () => {
    const first = rate(fresh(), Rating.Good, NOW, CONFIG).card
    const second = rate(first, Rating.Good, first.due, CONFIG).card
    expect(second.state).toBe(State.Review)
    expect(second.scheduled_days).toBeGreaterThanOrEqual(1)
    expect(second.due).toBe(first.due + second.scheduled_days * DAY)
  })

  it('Again on a review card is a lapse: Relearning, lapses + 1, due in 10 minutes', () => {
    const { card: mature, at } = study([Rating.Good, Rating.Good])
    const { card } = rate(mature, Rating.Again, at, CONFIG)
    expect(card.state).toBe(State.Relearning)
    expect(card.lapses).toBe(mature.lapses + 1)
    expect(card.due).toBe(at + 10 * MIN)
  })

  it('writes a review log that points at the card and records the state before', () => {
    const { log } = rate(fresh(), Rating.Good, NOW, CONFIG)
    expect(log).toMatchObject({
      cardId: '3000-test-n:en-th',
      rating: Rating.Good,
      state: State.New,
      reviewedAt: NOW,
      due: NOW,
    })
    expect('id' in log).toBe(false)
  })

  it('the log records a later review with the state it was in', () => {
    const first = rate(fresh(), Rating.Good, NOW, CONFIG).card
    const { log } = rate(first, Rating.Hard, first.due, CONFIG)
    expect(log).toMatchObject({
      state: State.Learning,
      rating: Rating.Hard,
      reviewedAt: first.due,
      // ts-fsrs's log `due` is the time of the previous review.
      due: NOW,
    })
  })

  it('does not modify the card passed in', () => {
    const card = fresh()
    const copy = structuredClone(card)
    rate(card, Rating.Good, NOW, CONFIG)
    expect(card).toEqual(copy)
  })

  it('round-trips through the stored shape: dates are epoch ms, ts-fsrs gets Dates', () => {
    const { card } = rate(fresh(), Rating.Good, NOW, CONFIG)
    expect(typeof card.due).toBe('number')
    expect(fromStoredCard(card).due).toEqual(new Date(NOW + 10 * MIN))
  })

  it('reviewing in the future (due early) still works', () => {
    const first = rate(fresh(), Rating.Good, NOW, CONFIG).card
    const early = rate(first, Rating.Good, NOW + 2 * MIN, CONFIG).card
    expect(early.reps).toBe(2)
    expect(early.last_review).toBe(NOW + 2 * MIN)
  })
})

describe('review duration', () => {
  it('rate() stores the duration on the log', () => {
    const { log } = rate(fresh(), Rating.Good, NOW, CONFIG, 4321)
    expect(log.durationMs).toBe(4321)
  })

  it('omits durationMs when none is given', () => {
    expect('durationMs' in rate(fresh(), Rating.Good, NOW, CONFIG).log).toBe(false)
  })

  it('caps at 60 seconds, so a card left open does not distort stats', () => {
    expect(rate(fresh(), Rating.Good, NOW, CONFIG, 10 * 60_000).log.durationMs).toBe(60_000)
    expect(capReviewDuration(60_000)).toBe(60_000)
    expect(capReviewDuration(60_001)).toBe(60_000)
  })

  it('rounds to whole milliseconds and never goes negative or NaN', () => {
    expect(capReviewDuration(1234.6)).toBe(1235)
    expect(capReviewDuration(-5)).toBe(0)
    expect(capReviewDuration(Number.NaN)).toBe(0)
    expect(capReviewDuration(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('interval labels match what is stored', () => {
  // Fuzz ON, as in the app: without it these tests could not see a seeding bug.
  const fuzzed: SchedulerConfig = { desiredRetention: 0.9, enableFuzz: true }

  /** New, learning and review cards, many of each, with different word ids. */
  const cards = Array.from({ length: 60 }, (_, i) => {
    const base = newStoredCard(`3000-word${String(i)}-n`, i % 2 === 0 ? 'en-th' : 'th-en', NOW)
    const past = NOW - (3 + (i % 40)) * DAY
    switch (i % 3) {
      case 0:
        return base
      case 1:
        return rate(base, Rating.Good, NOW - 10 * MIN, fuzzed).card // Learning
      default:
        return {
          ...base,
          state: State.Review,
          stability: 4 + i,
          difficulty: 5,
          scheduled_days: 3 + (i % 40),
          reps: 2 + (i % 5),
          due: NOW,
          last_review: past,
        }
    }
  })

  it('covers new, learning and review cards', () => {
    expect(new Set(cards.map((c) => c.state))).toEqual(
      new Set([State.New, State.Learning, State.Review]),
    )
  })

  it('previewIntervals(...) equals rate(...).card.due at the same moment', () => {
    for (const card of cards) {
      const preview = previewIntervals(card, NOW, fuzzed)
      for (const grade of GRADES) {
        expect(rate(card, grade, NOW, fuzzed).card.due).toBe(preview[grade])
      }
    }
  })

  it('the interval is the same when the answer comes later than the label was drawn', () => {
    const later = NOW + 37_123
    for (const card of cards) {
      const preview = previewIntervals(card, NOW, fuzzed)
      for (const grade of GRADES) {
        expect(rate(card, grade, later, fuzzed).card.due - later, card.id).toBe(
          preview[grade] - NOW,
        )
      }
    }
  })

  it('still fuzzes: cards with the same memory state get different intervals', () => {
    const dues = new Set(
      Array.from({ length: 40 }, (_, i) => {
        const card = {
          ...newStoredCard(`3000-same${String(i)}-n`, 'en-th', NOW),
          state: State.Review,
          stability: 30,
          difficulty: 5,
          scheduled_days: 30,
          reps: 3,
          last_review: NOW - 30 * DAY,
        }
        return previewIntervals(card, NOW, fuzzed)[Rating.Good]
      }),
    )
    expect(dues.size).toBeGreaterThan(3)
  })
})
