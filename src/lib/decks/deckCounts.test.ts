import { createEmptyCard, State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import { toStoredCard } from '../../db/mappers.ts'
import { getDeckCounts, sumDeckCounts } from './deckCounts.ts'

const NOW = Date.UTC(2026, 2, 1, 12, 0, 0)
const HOUR = 3_600_000

function card(
  wordId: string,
  state: State,
  dueOffsetHours: number,
  direction: Direction = 'en-th',
): StoredCard {
  const fsrsCard = {
    ...createEmptyCard(new Date(NOW)),
    state,
    due: new Date(NOW + dueOffsetHours * HOUR),
  }
  return toStoredCard(wordId, direction, fsrsCard)
}

const count = (ids: string[], cards: StoredCard[], direction: Direction = 'en-th') =>
  getDeckCounts(ids, cards, direction, NOW)

describe('getDeckCounts', () => {
  it('counts every word as new when there is no study history', () => {
    expect(count(['a', 'b', 'c'], [])).toEqual({ total: 3, new: 3, learning: 0, review: 0, due: 0 })
  })

  it('handles an empty deck', () => {
    expect(count([], [card('a', State.Review, -1)])).toEqual({
      total: 0,
      new: 0,
      learning: 0,
      review: 0,
      due: 0,
    })
  })

  it('counts learning, relearning and review cards by state', () => {
    const cards = [
      card('a', State.Learning, 5),
      card('b', State.Relearning, 5),
      card('c', State.Review, 5),
      card('d', State.Review, 5),
    ]
    expect(count(['a', 'b', 'c', 'd', 'e'], cards)).toEqual({
      total: 5,
      new: 1,
      learning: 2,
      review: 2,
      due: 0,
    })
  })

  it('counts started cards with due <= now as due, whatever their state', () => {
    const cards = [
      card('learning-past', State.Learning, -1),
      card('relearning-past', State.Relearning, -24),
      card('review-past', State.Review, -48),
      card('review-future', State.Review, 1),
    ]
    const counts = count(
      ['learning-past', 'relearning-past', 'review-past', 'review-future'],
      cards,
    )
    expect(counts.due).toBe(3)
    expect(counts.learning + counts.review).toBe(4)
  })

  it('treats a card due exactly now as due, and one millisecond later as not due', () => {
    const exact = { ...card('a', State.Review, 0), due: NOW }
    const later = { ...card('b', State.Review, 0), due: NOW + 1 }
    expect(count(['a'], [exact]).due).toBe(1)
    expect(count(['b'], [later]).due).toBe(0)
  })

  it('does not count a card still in State.New as due or started', () => {
    expect(count(['a'], [card('a', State.New, -5)])).toEqual({
      total: 1,
      new: 1,
      learning: 0,
      review: 0,
      due: 0,
    })
  })

  it('only looks at the requested direction', () => {
    const cards = [card('a', State.Review, -1, 'th-en')]
    expect(count(['a'], cards, 'en-th')).toMatchObject({ new: 1, review: 0, due: 0 })
    expect(count(['a'], cards, 'th-en')).toMatchObject({ new: 0, review: 1, due: 1 })
  })

  it('ignores cards for words outside the deck', () => {
    const cards = [card('elsewhere', State.Review, -1)]
    expect(count(['a'], cards)).toEqual({ total: 1, new: 1, learning: 0, review: 0, due: 0 })
  })

  it('counts a repeated word id once', () => {
    expect(count(['a', 'a'], [card('a', State.Review, -1)])).toEqual({
      total: 1,
      new: 0,
      learning: 0,
      review: 1,
      due: 1,
    })
  })

  it('always satisfies new + learning + review = total', () => {
    const cards = [
      card('a', State.Learning, -1),
      card('b', State.Review, 3),
      card('c', State.New, 0),
      card('d', State.Relearning, 1),
    ]
    const c = count(['a', 'b', 'c', 'd', 'e', 'f'], cards)
    expect(c.new + c.learning + c.review).toBe(c.total)
  })
})

describe('sumDeckCounts', () => {
  it('adds each field', () => {
    expect(
      sumDeckCounts([
        { total: 3, new: 1, learning: 1, review: 1, due: 2 },
        { total: 3, new: 3, learning: 0, review: 0, due: 0 },
      ]),
    ).toEqual({ total: 6, new: 4, learning: 1, review: 1, due: 2 })
  })

  it('returns zeros for nothing', () => {
    expect(sumDeckCounts([])).toEqual({ total: 0, new: 0, learning: 0, review: 0, due: 0 })
  })
})
