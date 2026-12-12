import { Rating, State, type Grade } from 'ts-fsrs'
import type { ReviewLogEntry } from '../../types/review.ts'
import { newStoredCard, rate, type SchedulerConfig } from '../scheduler/scheduler.ts'
import {
  createSession,
  popAnswer,
  recordAnswer,
  sessionStats,
  type AnsweredEntry,
  type SessionState,
} from './session.ts'

const NOW = new Date('2026-03-01T09:00:00.000Z').getTime()
const CONFIG: SchedulerConfig = { desiredRetention: 0.9, enableFuzz: false }

let nextLogId = 1
function answer(state: SessionState, wordId: string, at: number, rating: Grade = Rating.Good) {
  const previousCard = state.cards.find((c) => c.id === `${wordId}:en-th`)
  const base = previousCard ?? newStoredCard(wordId, 'en-th', at)
  const { card, log } = rate(base, rating, at, CONFIG, 2000)
  const logRow: ReviewLogEntry = { ...log, id: nextLogId++ }
  const entry: AnsweredEntry = {
    cardId: card.id,
    wordId,
    direction: 'en-th',
    kind: previousCard === undefined ? 'new' : 'learning',
    previousCard,
    logId: logRow.id,
  }
  return recordAnswer(state, { card, log: logRow, entry })
}

describe('recordAnswer', () => {
  it('adds the card, the log and the undo entry', () => {
    const next = answer(createSession([], []), 'a', NOW)
    expect(next.cards.map((c) => c.id)).toEqual(['a:en-th'])
    expect(next.logs).toHaveLength(1)
    expect(next.answered).toHaveLength(1)
  })

  it('replaces the old version of the card instead of adding a second', () => {
    let state = answer(createSession([], []), 'a', NOW)
    state = answer(state, 'a', NOW + 600_000, Rating.Hard)
    expect(state.cards).toHaveLength(1)
    expect(state.cards[0]?.reps).toBe(2)
    expect(state.logs).toHaveLength(2)
  })

  it('does not change the state it was given', () => {
    const before = createSession([], [])
    answer(before, 'a', NOW)
    expect(before).toEqual({ cards: [], logs: [], answered: [] })
  })
})

describe('popAnswer', () => {
  it('returns undefined when there is nothing to undo', () => {
    expect(popAnswer(createSession([], []))).toBeUndefined()
  })

  it('removes a card that the answer created, and its log', () => {
    const state = answer(createSession([], []), 'a', NOW)
    const popped = popAnswer(state)
    expect(popped?.state.cards).toEqual([])
    expect(popped?.state.logs).toEqual([])
    expect(popped?.state.answered).toEqual([])
    expect(popped?.entry.wordId).toBe('a')
  })

  it('restores the previous card exactly, and keeps older logs', () => {
    const first = answer(createSession([], []), 'a', NOW)
    const second = answer(first, 'a', NOW + 600_000, Rating.Again)
    const popped = popAnswer(second)
    expect(popped?.state.cards).toEqual(first.cards)
    expect(popped?.state.logs).toEqual(first.logs)
    expect(popped?.state.cards[0]?.state).toBe(State.Learning)
  })

  it('undoes several answers in reverse order (multi-level)', () => {
    let state = createSession([], [])
    const snapshots = [state]
    for (const [i, id] of ['a', 'b', 'c'].entries()) {
      state = answer(state, id, NOW + i * 1000)
      snapshots.push(state)
    }
    for (let i = 2; i >= 0; i--) {
      const popped = popAnswer(state)
      expect(popped).toBeDefined()
      state = popped?.state ?? state
      expect(state).toEqual(snapshots[i])
    }
    expect(popAnswer(state)).toBeUndefined()
  })

  it('leaves logs that were loaded before the session alone', () => {
    const sample = answer(createSession([], []), 'x', NOW).logs[0]
    if (sample === undefined) throw new Error('no log')
    const loaded: ReviewLogEntry = { ...sample, id: 999 }
    const state = answer(createSession([], [loaded]), 'a', NOW)
    expect(popAnswer(state)?.state.logs).toEqual([loaded])
  })
})

describe('sessionStats', () => {
  it('counts answers and the different cards among them; undo takes them back out', () => {
    let state = createSession([], [])
    expect(sessionStats(state)).toEqual({ answers: 0, cards: 0 })
    state = answer(answer(state, 'a', NOW), 'b', NOW + 1000)
    state = answer(state, 'a', NOW + 600_000)
    expect(sessionStats(state)).toEqual({ answers: 3, cards: 2 })
    state = popAnswer(state)?.state ?? state
    expect(sessionStats(state)).toEqual({ answers: 2, cards: 2 })
  })
})
