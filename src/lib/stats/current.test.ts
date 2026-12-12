import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import { newStoredCard } from '../scheduler/scheduler.ts'
import { cardStates, deckProgress, forecast, studiableWords, type StudyScope } from './current.ts'

const local = (month: number, day: number, hour = 12) =>
  new Date(2026, month - 1, day, hour).getTime()
const NOW = local(3, 10)

const card = (
  wordId: string,
  state: State,
  scheduled_days: number,
  due = NOW,
  direction: Direction = 'en-th',
): StoredCard => ({ ...newStoredCard(wordId, direction, NOW), state, scheduled_days, due })

const studiable = studiableWords(
  ['learn', 'relearn', 'young', 'mature', 'fresh', 'ignored', 'untranslated'],
  (id) => id !== 'untranslated',
  new Set(['ignored']),
)
const scope: StudyScope = { studiable, directions: ['en-th'] }
const CARDS = [
  card('learn', State.Learning, 0),
  card('relearn', State.Relearning, 0),
  card('young', State.Review, 20),
  card('mature', State.Review, 21),
  card('ignored', State.Review, 90),
  card('untranslated', State.Review, 90),
  card('mature', State.Review, 90, NOW, 'th-en'), // direction switched off
  card('fresh', State.New, 0),
]

describe('studiableWords', () => {
  it('leaves out ignored and untranslated words', () => {
    expect([...studiable]).toEqual(['learn', 'relearn', 'young', 'mature', 'fresh'])
  })
})

describe('cardStates', () => {
  it('splits young from mature at 21 days, without ignored or untranslated words', () => {
    expect(cardStates(CARDS, scope)).toEqual({ new: 1, learning: 2, young: 1, mature: 1 })
  })

  it('counts each enabled direction', () => {
    const both: StudyScope = { studiable, directions: ['en-th', 'th-en'] }
    expect(cardStates(CARDS, both)).toEqual({ new: 5, learning: 2, young: 1, mature: 2 })
  })
})

describe('forecast', () => {
  const review = (wordId: string, due: number) => card(wordId, State.Review, 5, due)
  const counts = (cards: StoredCard[]) =>
    forecast(cards, { studiable: new Set(cards.map((c) => c.wordId)), directions: ['en-th'] }, NOW)

  it('puts overdue and learning cards in today', () => {
    const result = counts([
      review('a', local(3, 1)),
      card('b', State.Learning, 0, local(3, 25)),
      card('c', State.Relearning, 0, NOW),
    ])
    expect(result[0]).toBe(3)
    expect(result.reduce((a, b) => a + b)).toBe(3)
  })

  it('buckets by study day, so 02:00 belongs to the day before', () => {
    const result = counts([
      review('a', local(3, 11, 2)), // still today
      review('b', local(3, 11, 9)), // tomorrow
      review('c', local(3, 12, 3)), // also tomorrow
      review('d', local(3, 12, 4)), // the day after
    ])
    expect(result.slice(0, 4)).toEqual([1, 2, 1, 0])
  })

  it('covers 30 days and drops what is later', () => {
    const result = counts([review('a', local(4, 8)), review('b', local(4, 9))])
    expect(result).toHaveLength(30)
    expect(result[29]).toBe(1)
    expect(result.reduce((a, b) => a + b)).toBe(1)
  })

  it('leaves out ignored words', () => {
    expect(forecast(CARDS, scope, NOW).reduce((a, b) => a + b)).toBe(4)
  })
})

describe('deckProgress', () => {
  it('counts mature, seen and studiable words', () => {
    const deck = ['young', 'mature', 'fresh', 'ignored', 'untranslated', 'mature']
    expect(deckProgress(deck, CARDS, scope)).toEqual({ total: 3, seen: 2, mature: 1 })
  })

  it('calls a word mature only when every enabled direction is', () => {
    const both: StudyScope = { studiable, directions: ['en-th', 'th-en'] }
    expect(deckProgress(['young', 'mature'], CARDS, both)).toEqual({
      total: 2,
      seen: 2,
      mature: 1,
    })
    const oneSide = CARDS.filter((c) => c.direction === 'en-th')
    expect(deckProgress(['mature'], oneSide, both).mature).toBe(0)
  })
})
