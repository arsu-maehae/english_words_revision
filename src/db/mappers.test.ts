import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import {
  cardKey,
  fromStoredCard,
  fromStoredReviewLog,
  toStoredCard,
  toStoredReviewLog,
} from './mappers.ts'

const NOW = new Date('2026-03-01T09:30:15.250Z')

describe('cardKey', () => {
  it('is `${wordId}:${direction}`', () => {
    expect(cardKey('3000-abandon-v', 'en-th')).toBe('3000-abandon-v:en-th')
  })
})

describe('card mapping', () => {
  it('stores dates as epoch ms and keeps every fsrs field', () => {
    const card = createEmptyCard(NOW)
    const stored = toStoredCard('3000-abandon-v', 'th-en', card)
    expect(stored).toMatchObject({
      id: '3000-abandon-v:th-en',
      wordId: '3000-abandon-v',
      direction: 'th-en',
      due: NOW.getTime(),
      state: State.New,
      reps: 0,
    })
    expect(typeof stored.due).toBe('number')
  })

  it('omits last_review before the first review', () => {
    const stored = toStoredCard('w', 'en-th', createEmptyCard(NOW))
    expect('last_review' in stored).toBe(false)
  })

  it('round-trips a new card (fsrs -> stored -> fsrs is deep-equal)', () => {
    const card = createEmptyCard(NOW)
    expect(fromStoredCard(toStoredCard('w', 'en-th', card))).toStrictEqual(card)
  })

  it.each([Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const)(
    'round-trips a reviewed card (rating %s)',
    (rating) => {
      const scheduler = fsrs()
      const first = scheduler.next(createEmptyCard(NOW), NOW, rating).card
      const later = new Date(NOW.getTime() + 3 * 86_400_000)
      const second = scheduler.next(first, later, rating).card
      for (const card of [first, second]) {
        expect(card.last_review).toBeInstanceOf(Date)
        expect(fromStoredCard(toStoredCard('w', 'en-th', card))).toStrictEqual(card)
      }
    },
  )

  it('does not leak id/wordId/direction into the fsrs card', () => {
    const card = fromStoredCard(toStoredCard('w', 'en-th', createEmptyCard(NOW)))
    expect(Object.keys(card)).not.toContain('wordId')
    expect(Object.keys(card)).not.toContain('direction')
    expect(Object.keys(card)).not.toContain('id')
  })
})

describe('review log mapping', () => {
  const scheduler = fsrs()
  const { log } = scheduler.next(createEmptyCard(NOW), NOW, Rating.Good)

  it('stores dates as ms and the review date as reviewedAt', () => {
    const stored = toStoredReviewLog('w:en-th', log)
    expect(stored).toMatchObject({
      cardId: 'w:en-th',
      rating: Rating.Good,
      reviewedAt: NOW.getTime(),
      due: log.due.getTime(),
    })
    expect('review' in stored).toBe(false)
    expect('id' in stored).toBe(false)
  })

  it('round-trips (fsrs -> stored -> fsrs is deep-equal)', () => {
    const stored = { ...toStoredReviewLog('w:en-th', log), id: 7 }
    expect(fromStoredReviewLog(stored)).toStrictEqual(log)
  })

  it('round-trips a later review of a reviewed card', () => {
    const first = scheduler.next(createEmptyCard(NOW), NOW, Rating.Good).card
    const later = new Date(NOW.getTime() + 5 * 86_400_000)
    const { log: second } = scheduler.next(first, later, Rating.Again)
    const stored = { ...toStoredReviewLog('w:en-th', second), id: 1 }
    expect(fromStoredReviewLog(stored)).toStrictEqual(second)
  })
})

describe('review log duration', () => {
  it('fromStoredReviewLog drops durationMs, which is not a ts-fsrs field', () => {
    const { log } = fsrs().next(createEmptyCard(NOW), NOW, Rating.Good)
    const stored = { ...toStoredReviewLog('w:en-th', log), id: 1, durationMs: 2500 }
    const back = fromStoredReviewLog(stored)
    expect('durationMs' in back).toBe(false)
    expect(back).toStrictEqual(log)
  })
})
