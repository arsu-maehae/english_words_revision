import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import type { WordEdit } from '../../types/translation.ts'
import { newStoredCard } from '../scheduler/scheduler.ts'
import { createLoadedTranslations } from '../translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../vocab/testFixtures.ts'
import { buildQueue, LEARN_AHEAD_MS, type QueueInput, type QueueResult } from './buildQueue.ts'
import { compareNewCardOrder } from './newCardOrder.ts'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** Local-time constructor, so the tests mean the same in every timezone. */
const local = (y: number, month: number, d: number, h = 0, min = 0) =>
  new Date(y, month - 1, d, h, min).getTime()

const NOW = local(2026, 3, 10, 12, 0)
const DAY_START = local(2026, 3, 10, 4, 0)

const SETTINGS: QueueInput['settings'] = {
  newCardsPerDay: 20,
  maxReviewsPerDay: 200,
  directions: ['en-th'],
}

/** Words word00..word(n-1), each with its own headword. */
function makeWords(count: number) {
  const entries = Array.from({ length: count }, (_, i) => {
    const word = `word${String(i).padStart(2, '0')}`
    return makeEntry({ id: `3000-${word}-n`, word })
  })
  return { ids: entries.map((e) => e.id), vocab: makeVocab(entries) }
}

const translate = (ids: readonly string[]) =>
  createLoadedTranslations(
    Object.fromEntries(ids.map((id) => [id, { thai: 'ก', verified: false }])),
  )

function card(
  wordId: string,
  state: State,
  due: number,
  direction: Direction = 'en-th',
): StoredCard {
  return { ...newStoredCard(wordId, direction, NOW), state, due }
}

function log(wordId: string, state: State, reviewedAt: number, direction: Direction = 'en-th') {
  return { cardId: `${wordId}:${direction}`, state, reviewedAt }
}

/** A default input: `count` translated words, no cards, no logs. */
function setup(count = 30, overrides: Partial<QueueInput> = {}) {
  const words = makeWords(count)
  const input: QueueInput = {
    deckWordIds: words.ids,
    vocab: words.vocab,
    cards: [],
    translations: translate(words.ids),
    settings: SETTINGS,
    todayLogs: [],
    now: NOW,
    ...overrides,
  }
  /** `w(i)`: the i-th word id (throws if out of range, which keeps the tests free of `?? ''`). */
  const w = (i: number): string => {
    const id = words.ids[i]
    if (id === undefined) throw new Error(`no word ${String(i)}`)
    return id
  }
  return { ids: words.ids, input, w }
}

const kinds = (result: QueueResult) => result.items.map((i) => i.kind)
const ids = (result: QueueResult) => result.items.map((i) => i.wordId)
const withSettings = (patch: Partial<QueueInput['settings']>): QueueInput['settings'] => ({
  ...SETTINGS,
  ...patch,
})

describe('buildQueue: translations', () => {
  it('leaves out words with no translation and counts them as awaiting', () => {
    const { ids: all, input } = setup(10)
    const translated = all.slice(0, 4)
    const result = buildQueue({ ...input, translations: translate(translated) })
    expect(new Set(ids(result))).toEqual(new Set(translated))
    expect(result.counts).toEqual({
      new: 4,
      learning: 0,
      review: 0,
      awaitingTranslation: 6,
      ignored: 0,
    })
  })

  it('leaves out due cards of untranslated words too', () => {
    const { input, w } = setup(3)
    const result = buildQueue({
      ...input,
      translations: translate([w(0)]),
      cards: [card(w(1), State.Review, NOW - DAY)],
    })
    expect(result.counts.review).toBe(0)
    expect(result.counts.awaitingTranslation).toBe(2)
  })

  it('a user edit with Thai counts as a translation', () => {
    const { input, w } = setup(3)
    const edit: WordEdit = { wordId: w(2), thai: 'แก้ไข', updatedAt: 1 }
    const result = buildQueue({
      ...input,
      translations: translate([]),
      edits: new Map([[edit.wordId, edit]]),
    })
    expect(ids(result)).toEqual([w(2)])
    expect(result.counts.awaitingTranslation).toBe(2)
  })

  it('a user edit without Thai does not', () => {
    const { input, w } = setup(2)
    const edit: WordEdit = { wordId: w(0), exampleEn: 'x', updatedAt: 1 }
    const result = buildQueue({
      ...input,
      translations: translate([]),
      edits: new Map([[edit.wordId, edit]]),
    })
    expect(result.items).toEqual([])
    expect(result.counts.awaitingTranslation).toBe(2)
  })

  it('a deck with no translated words is empty, not an error', () => {
    const { input } = setup(5)
    const result = buildQueue({ ...input, translations: translate([]) })
    expect(result.items).toEqual([])
    expect(result.counts).toEqual({
      new: 0,
      learning: 0,
      review: 0,
      awaitingTranslation: 5,
      ignored: 0,
    })
    expect(result.nextDueAt).toBeUndefined()
  })

  it('an empty deck is empty', () => {
    const result = buildQueue(setup(0).input)
    expect(result.items).toEqual([])
    expect(result.counts.awaitingTranslation).toBe(0)
  })

  it('counts a word listed twice once', () => {
    const { ids: all, input, w } = setup(3)
    const result = buildQueue({
      ...input,
      deckWordIds: [...all, ...all],
      translations: translate([w(0)]),
    })
    expect(result.counts.awaitingTranslation).toBe(2)
    expect(result.items).toHaveLength(1)
  })
})

describe('buildQueue: order and due', () => {
  it('orders due learning, then due review, then new', () => {
    const { input, w } = setup(10)
    const result = buildQueue({
      ...input,
      cards: [
        card(w(0), State.Review, NOW - 2 * DAY),
        card(w(1), State.Learning, NOW - 5 * MIN),
        card(w(2), State.Relearning, NOW - 1 * MIN),
        card(w(3), State.Review, NOW - 1 * DAY),
      ],
    })
    expect(kinds(result)).toEqual([
      'learning',
      'learning',
      'review',
      'review',
      ...Array<string>(6).fill('new'),
    ])
    // Oldest due first inside each group.
    expect(ids(result).slice(0, 4)).toEqual([w(1), w(2), w(0), w(3)])
    expect(result.counts).toMatchObject({ learning: 2, review: 2, new: 6 })
  })

  it('a learning card is due at its exact time: due now yes, a millisecond later no', () => {
    const { input, w } = setup(2, { settings: withSettings({ newCardsPerDay: 0 }) })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Learning, NOW), card(w(1), State.Relearning, NOW + 21 * MIN)],
    })
    expect(ids(result)).toEqual([w(0)])
    expect(result.nextDueAt).toBe(NOW + 21 * MIN)
  })

  describe('review cards are due for the whole study day', () => {
    const noNew = withSettings({ newCardsPerDay: 0 })
    const reviewIds = (cards: StoredCard[], now: number) => {
      const { input } = setup(cards.length, { settings: noNew })
      return ids(buildQueue({ ...input, cards, now }))
    }

    it('shows a review card due later today', () => {
      const { input, w } = setup(1, { settings: noNew })
      const result = buildQueue({ ...input, cards: [card(w(0), State.Review, NOW + 5 * HOUR)] })
      expect(kinds(result)).toEqual(['review'])
    })

    it('due tomorrow 09:30, studied tomorrow 09:00: shown', () => {
      const { input, w } = setup(1, { settings: noNew })
      const result = buildQueue({
        ...input,
        cards: [card(w(0), State.Review, local(2026, 3, 11, 9, 30))],
        now: local(2026, 3, 11, 9, 0),
      })
      expect(kinds(result)).toEqual(['review'])
    })

    it('the same card is not shown yet the evening before (still the previous study day)', () => {
      const { input, w } = setup(1, { settings: noNew })
      const result = buildQueue({
        ...input,
        cards: [card(w(0), State.Review, local(2026, 3, 11, 9, 30))],
        now: local(2026, 3, 10, 21, 0),
      })
      expect(result.items).toEqual([])
      expect(result.nextDueAt).toBe(local(2026, 3, 11, 9, 30))
    })

    it('the cutoff is the next 04:00: 03:59 is due today, 04:00 is tomorrow', () => {
      const { input, w } = setup(2, { settings: noNew })
      const result = buildQueue({
        ...input,
        cards: [
          card(w(0), State.Review, local(2026, 3, 11, 3, 59)),
          card(w(1), State.Review, local(2026, 3, 11, 4, 0)),
        ],
      })
      expect(ids(result)).toEqual([w(0)])
      expect(result.nextDueAt).toBe(local(2026, 3, 11, 4, 0))
    })

    it('after midnight but before 04:00 it is still the previous study day', () => {
      const { input, w } = setup(1, { settings: noNew })
      const cards = [card(w(0), State.Review, local(2026, 3, 10, 9, 0))]
      // At 01:00 on the 10th the study day is still the 9th: a card due 09:00 on the 10th waits.
      expect(buildQueue({ ...input, cards, now: local(2026, 3, 10, 1, 0) }).items).toEqual([])
      expect(buildQueue({ ...input, cards, now: local(2026, 3, 10, 4, 0) }).items).toHaveLength(1)
    })

    it('overdue cards still come first, then those due later today, by due time', () => {
      const cards = [
        card('3000-word00-n', State.Review, NOW + 2 * HOUR),
        card('3000-word01-n', State.Review, NOW - 3 * DAY),
        card('3000-word02-n', State.Review, NOW + 1 * HOUR),
      ]
      expect(reviewIds(cards, NOW)).toEqual(['3000-word01-n', '3000-word02-n', '3000-word00-n'])
    })

    it('does not change learning cards: a learning card due later today still waits', () => {
      const { input, w } = setup(1, { settings: noNew })
      const result = buildQueue({ ...input, cards: [card(w(0), State.Learning, NOW + 5 * HOUR)] })
      expect(result.items).toEqual([])
      expect(result.nextDueAt).toBe(NOW + 5 * HOUR)
    })

    it('counts toward the review limit like any other due review', () => {
      const { input, w } = setup(3, {
        settings: withSettings({ newCardsPerDay: 0, maxReviewsPerDay: 2 }),
      })
      const result = buildQueue({
        ...input,
        cards: [0, 1, 2].map((i) => card(w(i), State.Review, NOW + (i + 1) * HOUR)),
      })
      expect(result.counts.review).toBe(2)
      expect(result.heldBack.reviews).toBe(1)
    })
  })

  it('cards due at the same moment keep a stable order whatever order they are given in', () => {
    const { input, w } = setup(4, { settings: withSettings({ newCardsPerDay: 0 }) })
    const cards = [3, 1, 0, 2].map((i) => card(w(i), State.Review, NOW - HOUR))
    const forward = ids(buildQueue({ ...input, cards }))
    const backward = ids(buildQueue({ ...input, cards: [...cards].reverse() }))
    expect(forward).toEqual(backward)
    expect(forward).toEqual([...forward].sort())
  })

  it('does not treat a started card as new, and skips cards that are not due', () => {
    const { input, w } = setup(3)
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Review, NOW + DAY), card(w(1), State.Learning, NOW + HOUR)],
    })
    expect(ids(result)).toEqual([w(2)])
    expect(result.counts).toMatchObject({ new: 1, learning: 0, review: 0 })
  })

  it('a stored card still in State.New counts as new', () => {
    const { input, w } = setup(1)
    const result = buildQueue({ ...input, cards: [card(w(0), State.New, NOW)] })
    expect(result.items).toEqual([{ wordId: w(0), direction: 'en-th', kind: 'new' }])
  })

  it('ignores cards of other words and of directions that are switched off', () => {
    const { input, w } = setup(2, { settings: withSettings({ newCardsPerDay: 0 }) })
    const result = buildQueue({
      ...input,
      deckWordIds: [w(0)],
      cards: [
        card(w(1), State.Review, NOW - DAY), // not in this deck
        card(w(0), State.Review, NOW - DAY, 'th-en'), // direction is off
      ],
    })
    expect(result.items).toEqual([])
    expect(result.nextDueAt).toBeUndefined()
  })
})

describe('buildQueue: review limit', () => {
  const reviewCards = (words: string[], count: number) =>
    words.slice(0, count).map((id, i) => card(id, State.Review, NOW - (count - i) * HOUR))

  it('shows at most maxReviewsPerDay, most overdue first', () => {
    const { ids: all, input } = setup(10, {
      settings: withSettings({ maxReviewsPerDay: 4, newCardsPerDay: 0 }),
    })
    const result = buildQueue({ ...input, cards: reviewCards(all, 8) })
    expect(result.counts.review).toBe(4)
    expect(ids(result)).toEqual(all.slice(0, 4))
    expect(result.heldBack.reviews).toBe(4)
  })

  it('subtracts reviews already done today (log rows whose state was Review)', () => {
    const { ids: all, input } = setup(10, {
      settings: withSettings({ maxReviewsPerDay: 5, newCardsPerDay: 0 }),
    })
    const result = buildQueue({
      ...input,
      cards: reviewCards(all, 8),
      todayLogs: [
        log('x1', State.Review, DAY_START + HOUR),
        log('x2', State.Review, DAY_START + 2 * HOUR),
        log('x3', State.Review, DAY_START + 3 * HOUR),
      ],
    })
    expect(result.counts.review).toBe(2)
    expect(result.heldBack.reviews).toBe(6)
  })

  it('the same card reviewed twice today counts twice', () => {
    const { ids: all, input } = setup(10, {
      settings: withSettings({ maxReviewsPerDay: 3, newCardsPerDay: 0 }),
    })
    const result = buildQueue({
      ...input,
      cards: reviewCards(all, 5),
      todayLogs: [
        log('x', State.Review, DAY_START + HOUR),
        log('x', State.Review, DAY_START + 2 * HOUR),
      ],
    })
    expect(result.counts.review).toBe(1)
  })

  it('new, learning and relearning log rows do not use up the review limit', () => {
    const { ids: all, input } = setup(10, {
      settings: withSettings({ maxReviewsPerDay: 3, newCardsPerDay: 0 }),
    })
    const result = buildQueue({
      ...input,
      cards: reviewCards(all, 5),
      todayLogs: [
        log('a', State.New, DAY_START + HOUR),
        log('b', State.Learning, DAY_START + HOUR),
        log('c', State.Relearning, DAY_START + HOUR),
      ],
    })
    expect(result.counts.review).toBe(3)
  })

  it('learning cards are never limited by the review limit', () => {
    const { input, w } = setup(10, {
      settings: withSettings({ maxReviewsPerDay: 0, newCardsPerDay: 0 }),
    })
    const result = buildQueue({
      ...input,
      cards: [
        card(w(0), State.Learning, NOW - MIN),
        card(w(1), State.Relearning, NOW - MIN),
        card(w(2), State.Review, NOW - MIN),
      ],
    })
    expect(result.counts).toMatchObject({ learning: 2, review: 0 })
    expect(result.heldBack.reviews).toBe(1)
  })

  it('a limit used up or exceeded shows no reviews and never goes negative', () => {
    const { ids: all, input } = setup(10, {
      settings: withSettings({ maxReviewsPerDay: 2, newCardsPerDay: 0 }),
    })
    const todayLogs = [1, 2, 3, 4].map((i) =>
      log(`x${String(i)}`, State.Review, DAY_START + i * MIN),
    )
    const result = buildQueue({ ...input, cards: reviewCards(all, 3), todayLogs })
    expect(result.counts.review).toBe(0)
    expect(result.heldBack.reviews).toBe(3)
  })
})

describe('buildQueue: new card limit', () => {
  it('can introduce 2000 new cards in a day', () => {
    const { input } = setup(2100, { settings: withSettings({ newCardsPerDay: 2000 }) })
    const result = buildQueue(input)
    expect(result.counts.new).toBe(2000)
    expect(result.heldBack.newCards).toBe(100)
  })

  it('shows at most newCardsPerDay', () => {
    const { input } = setup(30, { settings: withSettings({ newCardsPerDay: 7 }) })
    const result = buildQueue(input)
    expect(result.counts.new).toBe(7)
    expect(result.heldBack.newCards).toBe(23)
  })

  it('subtracts cards introduced today (log rows whose state was New)', () => {
    const { input } = setup(30, { settings: withSettings({ newCardsPerDay: 5 }) })
    const result = buildQueue({
      ...input,
      todayLogs: [
        log('x1', State.New, DAY_START + HOUR),
        log('x2', State.New, DAY_START + 2 * HOUR),
      ],
    })
    expect(result.counts.new).toBe(3)
  })

  it('counts a card introduced today once, however many log rows say so', () => {
    const { input } = setup(30, { settings: withSettings({ newCardsPerDay: 5 }) })
    const result = buildQueue({
      ...input,
      todayLogs: [
        log('x1', State.New, DAY_START + HOUR),
        log('x1', State.New, DAY_START + 2 * HOUR),
      ],
    })
    expect(result.counts.new).toBe(4)
  })

  it('review and learning log rows do not use up the new limit', () => {
    const { input } = setup(30, { settings: withSettings({ newCardsPerDay: 5 }) })
    const result = buildQueue({
      ...input,
      todayLogs: [
        log('x1', State.Review, DAY_START + HOUR),
        log('x2', State.Learning, DAY_START + HOUR),
      ],
    })
    expect(result.counts.new).toBe(5)
  })

  it('a limit used up (or zero) shows no new cards', () => {
    const { input } = setup(30, { settings: withSettings({ newCardsPerDay: 2 }) })
    const used = [1, 2, 3].map((i) => log(`x${String(i)}`, State.New, DAY_START + i * MIN))
    expect(buildQueue({ ...input, todayLogs: used }).counts.new).toBe(0)
    expect(buildQueue({ ...input, settings: withSettings({ newCardsPerDay: 0 }) }).counts.new).toBe(
      0,
    )
  })

  it('the new limit and the review limit are independent', () => {
    const { input, w } = setup(30, {
      settings: withSettings({ newCardsPerDay: 3, maxReviewsPerDay: 1 }),
    })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Review, NOW - HOUR), card(w(1), State.Review, NOW - HOUR)],
    })
    expect(result.counts).toMatchObject({ review: 1, new: 3 })
  })
})

describe('buildQueue: the 04:00 study day boundary', () => {
  const settings = withSettings({ newCardsPerDay: 5, maxReviewsPerDay: 3 })

  it('at 04:00 the previous study day’s logs no longer count', () => {
    const { input } = setup(30, { settings })
    const todayLogs = [
      log('a', State.New, local(2026, 3, 10, 3, 59)),
      log('b', State.New, local(2026, 3, 10, 3, 59)),
    ]
    const result = buildQueue({ ...input, now: local(2026, 3, 10, 4, 0), todayLogs })
    expect(result.counts.new).toBe(5)
  })

  it('a log at exactly 04:00 counts for the new day', () => {
    const { input } = setup(30, { settings })
    const todayLogs = [log('a', State.New, local(2026, 3, 10, 4, 0))]
    const result = buildQueue({ ...input, now: local(2026, 3, 10, 4, 0), todayLogs })
    expect(result.counts.new).toBe(4)
  })

  it('at 03:59 the evening’s logs still count: it is still yesterday’s study day', () => {
    const { input } = setup(30, { settings })
    const todayLogs = [
      log('a', State.New, local(2026, 3, 9, 23, 0)),
      log('b', State.New, local(2026, 3, 10, 1, 0)),
    ]
    const result = buildQueue({ ...input, now: local(2026, 3, 10, 3, 59), todayLogs })
    expect(result.counts.new).toBe(3)
  })

  it('at 03:59 a log from before the previous 04:00 is ignored', () => {
    const { input } = setup(30, { settings })
    const todayLogs = [log('a', State.New, local(2026, 3, 9, 3, 59))]
    const result = buildQueue({ ...input, now: local(2026, 3, 10, 3, 59), todayLogs })
    expect(result.counts.new).toBe(5)
  })

  it('the review limit follows the same boundary', () => {
    const { ids: all, input } = setup(10, {
      settings: withSettings({ ...settings, newCardsPerDay: 0 }),
    })
    const cards = all.slice(0, 5).map((id) => card(id, State.Review, local(2026, 3, 9, 12, 0)))
    const todayLogs = [1, 2, 3].map((i) =>
      log(`x${String(i)}`, State.Review, local(2026, 3, 10, 3, 30)),
    )
    const before = buildQueue({ ...input, cards, now: local(2026, 3, 10, 3, 59), todayLogs })
    const after = buildQueue({ ...input, cards, now: local(2026, 3, 10, 4, 0), todayLogs })
    expect(before.counts.review).toBe(0) // 3 reviews already done in this study day
    expect(after.counts.review).toBe(3) // new study day: the limit is fresh
  })

  it('the same-day rules reset at 04:00 too: a headword blocked yesterday is free today', () => {
    const entries = [
      makeEntry({ id: '3000-bank-n', word: 'bank' }),
      makeEntry({ id: '3000-bank-v', word: 'bank' }),
    ]
    const wordIds = entries.map((e) => e.id)
    const base = {
      deckWordIds: wordIds,
      vocab: makeVocab(entries),
      cards: [],
      translations: translate(wordIds),
      settings: SETTINGS,
    }
    const todayLogs = [log('3000-bank-n', State.New, local(2026, 3, 10, 3, 0))]
    const before = buildQueue({ ...base, now: local(2026, 3, 10, 3, 59), todayLogs })
    const after = buildQueue({ ...base, now: local(2026, 3, 10, 4, 0), todayLogs })
    expect(before.items).toEqual([])
    expect(after.items).toHaveLength(1)
  })
})

describe('buildQueue: new card order', () => {
  const bigLimit = withSettings({ newCardsPerDay: 30 })

  it('is shuffled: not alphabetical and not the input order', () => {
    const { ids: all, input } = setup(30, { settings: bigLimit })
    const order = ids(buildQueue(input))
    expect(order).toHaveLength(30)
    expect(order).not.toEqual(all)
    expect(order).not.toEqual([...all].sort())
    expect(order).toEqual([...all].sort(compareNewCardOrder))
  })

  it('is the same every session, whatever order the deck lists its words in', () => {
    const { ids: all, input } = setup(30, { settings: bigLimit })
    const expected = ids(buildQueue(input))
    expect(ids(buildQueue(input))).toEqual(expected)
    expect(ids(buildQueue({ ...input, deckWordIds: [...all].reverse() }))).toEqual(expected)
    expect(ids(buildQueue({ ...input, now: NOW + 5 * HOUR }))).toEqual(expected)
  })

  it('a smaller limit shows a prefix of the same order', () => {
    const { input } = setup(30, { settings: bigLimit })
    const full = ids(buildQueue(input))
    const five = ids(buildQueue({ ...input, settings: withSettings({ newCardsPerDay: 5 }) }))
    expect(five).toEqual(full.slice(0, 5))
  })

  it('after some words are studied, the rest keep their relative order', () => {
    const { input } = setup(30, { settings: bigLimit })
    const full = ids(buildQueue(input))
    const studied = full.slice(0, 3).map((id) => card(id, State.Review, NOW + DAY))
    expect(ids(buildQueue({ ...input, cards: studied }))).toEqual(full.slice(3))
  })
})

describe('buildQueue: one headword per study day', () => {
  const banks = ['3000-bank-n', '3000-bank-v', '3000-Bank-x']

  function bankDeck(others = 6): QueueInput {
    const entries = [
      makeEntry({ id: '3000-bank-n', word: 'bank' }),
      makeEntry({ id: '3000-bank-v', word: 'bank' }),
      makeEntry({ id: '3000-Bank-x', word: 'Bank' }),
      ...Array.from({ length: others }, (_, i) =>
        makeEntry({ id: `3000-other${String(i)}-n`, word: `other${String(i)}` }),
      ),
    ]
    const wordIds = entries.map((e) => e.id)
    return {
      deckWordIds: wordIds,
      vocab: makeVocab(entries),
      cards: [],
      translations: translate(wordIds),
      settings: withSettings({ newCardsPerDay: 100 }),
      todayLogs: [],
      now: NOW,
    }
  }

  it('introduces only one card per headword (case-insensitive)', () => {
    const result = ids(buildQueue(bankDeck()))
    expect(result.filter((id) => banks.includes(id))).toHaveLength(1)
    expect(result).toHaveLength(7) // 6 others + one "bank"
  })

  it('the earlier one in the stable order is introduced; the later ones wait', () => {
    const first = [...banks].sort(compareNewCardOrder)[0]
    expect(ids(buildQueue(bankDeck()))).toContain(first)
  })

  it('a waiting card does not use up a slot: the next word takes it', () => {
    const limited = buildQueue({
      ...bankDeck(10),
      settings: withSettings({ newCardsPerDay: 5 }),
    })
    expect(limited.counts.new).toBe(5)
    expect(new Set(ids(limited)).size).toBe(5)
  })

  it('a headword introduced earlier today blocks the others today', () => {
    const result = buildQueue({
      ...bankDeck(),
      todayLogs: [log('3000-bank-v', State.New, DAY_START + HOUR)],
    })
    expect(ids(result).filter((id) => banks.includes(id))).toEqual([])
  })

  it('on a later day another sense of the headword can be introduced, one per day', () => {
    const result = ids(
      buildQueue({ ...bankDeck(), cards: [card('3000-bank-v', State.Review, NOW + 3 * DAY)] }),
    )
    const banksShown = result.filter((id) => banks.includes(id))
    expect(banksShown).toHaveLength(1)
    expect(banksShown).not.toContain('3000-bank-v')
  })

  it('headwords that differ only in case or surrounding spaces are the same headword', () => {
    const entries = [
      makeEntry({ id: 'a', word: ' Polish ' }),
      makeEntry({ id: 'b', word: 'polish' }),
    ]
    const result = buildQueue({
      deckWordIds: ['a', 'b'],
      vocab: makeVocab(entries),
      cards: [],
      translations: translate(['a', 'b']),
      settings: SETTINGS,
      todayLogs: [],
      now: NOW,
    })
    expect(result.items).toHaveLength(1)
  })

  it('does not hold back review cards that share a headword', () => {
    const entries = [makeEntry({ id: 'a', word: 'bank' }), makeEntry({ id: 'b', word: 'bank' })]
    const result = buildQueue({
      deckWordIds: ['a', 'b'],
      vocab: makeVocab(entries),
      cards: [card('a', State.Review, NOW - HOUR), card('b', State.Review, NOW - HOUR)],
      translations: translate(['a', 'b']),
      settings: SETTINGS,
      todayLogs: [],
      now: NOW,
    })
    expect(kinds(result)).toEqual(['review', 'review'])
  })
})

describe('buildQueue: both directions', () => {
  const both = withSettings({ directions: ['en-th', 'th-en'], newCardsPerDay: 100 })

  it('never introduces both directions of a word on the same day', () => {
    const { ids: all, input } = setup(10, { settings: both })
    const result = buildQueue(input)
    expect(result.items).toHaveLength(10)
    expect(new Set(ids(result))).toEqual(new Set(all))
    expect(result.items.every((i) => i.direction === 'en-th')).toBe(true)
  })

  it('a direction introduced earlier today blocks the other direction today', () => {
    const { input, w } = setup(3, { settings: both })
    const result = buildQueue({
      ...input,
      todayLogs: [log(w(0), State.New, DAY_START + HOUR, 'th-en')],
    })
    expect(ids(result)).not.toContain(w(0))
    expect(result.items).toHaveLength(2)
  })

  it('the other direction becomes available on a later day', () => {
    const { ids: all, input } = setup(3, { settings: both })
    const started = all.map((id) => card(id, State.Review, NOW + 3 * DAY, 'en-th'))
    const result = buildQueue({ ...input, cards: started })
    expect(result.items).toHaveLength(3)
    expect(result.items.every((i) => i.direction === 'th-en' && i.kind === 'new')).toBe(true)
  })

  it('the limit counts cards and follows the stable word order', () => {
    const { input } = setup(10, { settings: both })
    const four = buildQueue({ ...input, settings: withSettings({ ...both, newCardsPerDay: 4 }) })
    const all = buildQueue(input)
    expect(four.counts.new).toBe(4)
    expect(ids(four)).toEqual(ids(all).slice(0, 4))
  })

  it('reviews of both directions are shown', () => {
    const { input, w } = setup(3, { settings: withSettings({ ...both, newCardsPerDay: 0 }) })
    const result = buildQueue({
      ...input,
      cards: [
        card(w(0), State.Review, NOW - HOUR, 'en-th'),
        card(w(0), State.Review, NOW - HOUR, 'th-en'),
      ],
    })
    expect(result.items.map((i) => i.direction).sort()).toEqual(['en-th', 'th-en'])
  })

  it('with only th-en enabled, new cards are th-en and en-th cards are ignored', () => {
    const { input, w } = setup(2, { settings: withSettings({ directions: ['th-en'] }) })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Review, NOW - HOUR, 'en-th')],
    })
    expect(result.items.every((i) => i.direction === 'th-en')).toBe(true)
    expect(result.counts).toMatchObject({ review: 0, new: 2 })
  })
})

describe('buildQueue: learn-ahead and nextDueAt', () => {
  const noNew = withSettings({ newCardsPerDay: 0 })

  it('shows a learning card due within 20 minutes when nothing else is queued', () => {
    const { input, w } = setup(3, { settings: noNew })
    const result = buildQueue({ ...input, cards: [card(w(0), State.Learning, NOW + 19 * MIN)] })
    expect(result.items).toEqual([{ wordId: w(0), direction: 'en-th', kind: 'learning' }])
    expect(result.learnAhead).toBe(true)
    expect(result.counts.learning).toBe(1)
  })

  it('the window includes exactly 20 minutes and excludes anything later', () => {
    const { input, w } = setup(3, { settings: noNew })
    expect(LEARN_AHEAD_MS).toBe(20 * MIN)
    const edge = buildQueue({ ...input, cards: [card(w(0), State.Learning, NOW + 20 * MIN)] })
    expect(edge.items).toHaveLength(1)
    const late = buildQueue({ ...input, cards: [card(w(0), State.Learning, NOW + 20 * MIN + 1)] })
    expect(late.items).toEqual([])
    expect(late.learnAhead).toBe(false)
    expect(late.nextDueAt).toBe(NOW + 20 * MIN + 1)
  })

  it('applies to relearning cards but not to review cards due on a later day', () => {
    const { input, w } = setup(3, { settings: noNew })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Relearning, NOW + 10 * MIN), card(w(1), State.Review, NOW + DAY)],
    })
    expect(ids(result)).toEqual([w(0)])
    expect(result.nextDueAt).toBe(NOW + DAY) // the review card
  })

  it('is not used when something else is queued (new cards)', () => {
    const { input, w } = setup(3)
    const result = buildQueue({ ...input, cards: [card(w(0), State.Learning, NOW + 5 * MIN)] })
    expect(result.learnAhead).toBe(false)
    expect(kinds(result)).toEqual(['new', 'new'])
    expect(result.nextDueAt).toBe(NOW + 5 * MIN)
  })

  it('is not used when a learning card is due now', () => {
    const { input, w } = setup(3, { settings: noNew })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Learning, NOW - MIN), card(w(1), State.Learning, NOW + 5 * MIN)],
    })
    expect(ids(result)).toEqual([w(0)])
    expect(result.learnAhead).toBe(false)
    expect(result.nextDueAt).toBe(NOW + 5 * MIN)
  })

  it('shows learn-ahead cards soonest first', () => {
    const { input, w } = setup(3, { settings: noNew })
    const result = buildQueue({
      ...input,
      cards: [
        card(w(0), State.Learning, NOW + 15 * MIN),
        card(w(1), State.Learning, NOW + 4 * MIN),
      ],
    })
    expect(ids(result)).toEqual([w(1), w(0)])
  })

  it('works when the new limit is used up, so the last learning cards can finish', () => {
    const { input, w } = setup(30, { settings: withSettings({ newCardsPerDay: 1 }) })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Learning, NOW + 10 * MIN)],
      todayLogs: [log(w(0), State.New, NOW - 10 * MIN)],
    })
    expect(kinds(result)).toEqual(['learning'])
    expect(result.learnAhead).toBe(true)
  })

  it('nextDueAt is the earliest due time among started cards that are not queued', () => {
    const { input, w } = setup(5, { settings: noNew })
    const result = buildQueue({
      ...input,
      cards: [
        card(w(0), State.Review, NOW + 3 * DAY),
        card(w(1), State.Review, NOW + 1 * DAY),
        card(w(2), State.Learning, NOW + 2 * HOUR),
      ],
    })
    expect(result.items).toEqual([])
    expect(result.nextDueAt).toBe(NOW + 2 * HOUR)
  })

  it('nextDueAt is undefined when nothing is waiting', () => {
    expect(buildQueue(setup(3, { settings: noNew }).input).nextDueAt).toBeUndefined()
  })

  it('nextDueAt ignores cards that are in the queue', () => {
    const { input, w } = setup(3, { settings: noNew })
    const result = buildQueue({
      ...input,
      cards: [card(w(0), State.Review, NOW - HOUR), card(w(1), State.Review, NOW + DAY)],
    })
    expect(result.nextDueAt).toBe(NOW + DAY)
  })
})

describe('buildQueue: nextLearning (the card to wait for)', () => {
  const noNew = withSettings({ newCardsPerDay: 0 })
  const run = (cards: StoredCard[], now = NOW) => {
    const { input } = setup(5, { settings: noNew })
    return buildQueue({ ...input, cards, now })
  }
  const W0 = '3000-word00-n'
  const W1 = '3000-word01-n'

  it.each([1, 19])('%i minutes ahead: queued now, nothing to wait for', (minutes) => {
    const result = run([card(W0, State.Learning, NOW + minutes * MIN)])
    expect(ids(result)).toEqual([W0])
    expect(result.nextLearning).toBeUndefined()
  })

  it.each([
    ['25 minutes', 25 * MIN],
    ['5 hours', 5 * HOUR],
  ])('%s ahead: not queued, but the day is not over', (_name, ahead) => {
    const result = run([card(W0, State.Learning, NOW + ahead)])
    expect(result.items).toEqual([])
    expect(result.nextLearning).toEqual({
      item: { wordId: W0, direction: 'en-th', kind: 'learning' },
      dueAt: NOW + ahead,
    })
  })

  it('nothing pending: undefined', () => {
    expect(run([]).nextLearning).toBeUndefined()
  })

  it('is the soonest of them', () => {
    const result = run([
      card(W0, State.Learning, NOW + 3 * HOUR),
      card(W1, State.Relearning, NOW + HOUR),
    ])
    expect(result.nextLearning?.item.wordId).toBe(W1)
  })

  it('ignores a learning card due after the next 04:00', () => {
    const at = local(2026, 3, 11, 1, 0) // study day of the 10th, until 04:00
    expect(
      run([card(W0, State.Learning, local(2026, 3, 11, 3, 59))], at).nextLearning,
    ).toBeDefined()
    expect(
      run([card(W0, State.Learning, local(2026, 3, 11, 4, 0))], at).nextLearning,
    ).toBeUndefined()
  })

  it('ignores review cards, even ones held back by the limit and due later today', () => {
    const { input, w } = setup(3, {
      settings: withSettings({ newCardsPerDay: 0, maxReviewsPerDay: 0 }),
    })
    const result = buildQueue({ ...input, cards: [card(w(0), State.Review, NOW + 2 * HOUR)] })
    expect(result.items).toEqual([])
    expect(result.nextLearning).toBeUndefined()
  })
})

describe('buildQueue: purity', () => {
  it('does not change its inputs', () => {
    const { input, w } = setup(10)
    const full: QueueInput = {
      ...input,
      cards: [card(w(0), State.Review, NOW - HOUR), card(w(1), State.Learning, NOW - MIN)],
      todayLogs: [log(w(2), State.New, DAY_START + HOUR)],
    }
    const snapshot = structuredClone({
      deckWordIds: full.deckWordIds,
      cards: full.cards,
      todayLogs: full.todayLogs,
      settings: full.settings,
    })
    buildQueue(full)
    expect({
      deckWordIds: full.deckWordIds,
      cards: full.cards,
      todayLogs: full.todayLogs,
      settings: full.settings,
    }).toEqual(snapshot)
  })

  it('returns the same result for the same input', () => {
    const { input } = setup(30)
    expect(buildQueue(input)).toEqual(buildQueue(input))
  })
})
