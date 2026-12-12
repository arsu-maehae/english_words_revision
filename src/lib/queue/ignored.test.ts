import { State } from 'ts-fsrs'
import type { StoredCard } from '../../types/card.ts'
import { newStoredCard } from '../scheduler/scheduler.ts'
import { createLoadedTranslations } from '../translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../vocab/testFixtures.ts'
import { buildQueue } from './buildQueue.ts'
import { getTodaySummary } from './todaySummary.ts'

const NOW = new Date(2026, 2, 10, 12, 0).getTime()
const HOUR = 3_600_000
const SETTINGS = { newCardsPerDay: 20, maxReviewsPerDay: 200, directions: ['en-th' as const] }

// learning and review are due now, later is a learning card due in an hour, fresh is new,
// and bare has no translation.
const NAMES = ['learning', 'review', 'later', 'fresh', 'bare']
const vocab = makeVocab(NAMES.map((word) => makeEntry({ id: word, word })))
const translations = createLoadedTranslations(
  Object.fromEntries(
    NAMES.filter((n) => n !== 'bare').map((n) => [n, { thai: 'ก', verified: false }]),
  ),
)
const card = (wordId: string, state: State, due: number): StoredCard => ({
  ...newStoredCard(wordId, 'en-th', NOW),
  state,
  due,
})
const cards = [
  card('learning', State.Learning, NOW - 1000),
  card('review', State.Review, NOW - 1000),
  card('later', State.Learning, NOW + HOUR),
]

const run = (ignored?: string[]) =>
  buildQueue({
    deckWordIds: NAMES,
    vocab,
    cards,
    translations,
    settings: SETTINGS,
    todayLogs: [],
    now: NOW,
    ...(ignored ? { ignored: new Set(ignored) } : {}),
  })

describe('buildQueue and ignored words', () => {
  it('leaves ignored words out of the new, learning and review queues', () => {
    expect(run().items.map((i) => i.wordId)).toEqual(['learning', 'review', 'fresh'])
    const result = run(['learning', 'review', 'fresh'])
    expect(result.items).toEqual([])
    expect(result.counts).toEqual({
      new: 0,
      learning: 0,
      review: 0,
      awaitingTranslation: 1,
      ignored: 3,
    })
  })

  it('does not wait for an ignored learning card', () => {
    expect(run().nextLearning?.item.wordId).toBe('later')
    const result = run(['later'])
    expect(result.nextLearning).toBeUndefined()
    expect(result.nextDueAt).toBeUndefined()
  })

  it('counts an ignored untranslated word as ignored, not as awaiting', () => {
    expect(run(['bare']).counts).toMatchObject({ awaitingTranslation: 0, ignored: 1 })
  })

  it('counts only words of this deck', () => {
    expect(run(['not-in-deck']).counts.ignored).toBe(0)
  })

  it('brings the word back with its progress once un-ignored', () => {
    const before = JSON.stringify(cards)
    run(['learning', 'review'])
    expect(JSON.stringify(cards)).toBe(before)
    expect(run([]).counts).toMatchObject({ learning: 1, review: 1, new: 1, ignored: 0 })
  })
})

describe('getTodaySummary and ignored words', () => {
  const summary = (ignored: string[]) =>
    getTodaySummary({
      cards,
      settings: SETTINGS,
      todayLogs: [{ cardId: 'review:en-th', state: State.New, reviewedAt: NOW - HOUR }],
      ignored: new Set(ignored),
      now: NOW,
    })

  it('does not count ignored cards as waiting, but keeps what was studied', () => {
    expect(summary([])).toMatchObject({ reviewsDue: 2, studied: 1 })
    expect(summary(['review', 'learning'])).toMatchObject({ reviewsDue: 0, studied: 1 })
  })
})
