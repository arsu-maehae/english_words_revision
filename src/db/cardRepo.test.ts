import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../types/card.ts'
import * as cardRepo from './cardRepo.ts'
import { toStoredCard } from './mappers.ts'
import { resetDatabase } from './test-utils.ts'

const NOW = new Date('2026-03-01T09:00:00.000Z')
const HOUR = 3_600_000

/** A stored card that has been reviewed once and is due `dueInHours` from NOW. */
function reviewed(wordId: string, direction: Direction, dueInHours: number): StoredCard {
  const card = fsrs().next(createEmptyCard(NOW), NOW, Rating.Good).card
  return { ...toStoredCard(wordId, direction, card), due: NOW.getTime() + dueInHours * HOUR }
}

beforeEach(resetDatabase)

describe('cardRepo', () => {
  it('returns undefined for a word that was never studied', async () => {
    expect(await cardRepo.getCard('3000-abandon-v', 'en-th')).toBeUndefined()
  })

  it('puts and gets a card by word + direction', async () => {
    const card = reviewed('w1', 'en-th', 1)
    await cardRepo.putCard(card)
    expect(await cardRepo.getCard('w1', 'en-th')).toEqual({
      ...card,
      updatedAt: expect.any(Number) as number,
    })
    expect(await cardRepo.getCard('w1', 'th-en')).toBeUndefined()
  })

  it('putCard replaces an existing card', async () => {
    await cardRepo.putCard(reviewed('w1', 'en-th', 1))
    await cardRepo.putCard({ ...reviewed('w1', 'en-th', 1), reps: 9 })
    expect((await cardRepo.getAllCards()).map((c) => c.reps)).toEqual([9])
  })

  it('keeps one card per word + direction', async () => {
    await cardRepo.putCard(reviewed('w1', 'en-th', 1))
    await cardRepo.putCard(reviewed('w1', 'th-en', 1))
    expect(await cardRepo.getAllCards()).toHaveLength(2)
  })

  describe('getCardsByWordIds', () => {
    beforeEach(async () => {
      await cardRepo.putCard(reviewed('w1', 'en-th', 1))
      await cardRepo.putCard(reviewed('w1', 'th-en', 1))
      await cardRepo.putCard(reviewed('w2', 'en-th', 1))
      await cardRepo.putCard(reviewed('w3', 'en-th', 1))
    })

    it('returns cards for both directions by default', async () => {
      const cards = await cardRepo.getCardsByWordIds(['w1', 'w2'])
      expect(cards.map((c) => c.id).sort()).toEqual(['w1:en-th', 'w1:th-en', 'w2:en-th'])
    })

    it('filters by direction', async () => {
      const cards = await cardRepo.getCardsByWordIds(['w1', 'w2'], 'th-en')
      expect(cards.map((c) => c.id)).toEqual(['w1:th-en'])
    })

    it('ignores words with no card, and an empty list', async () => {
      expect(await cardRepo.getCardsByWordIds(['nope'])).toEqual([])
      expect(await cardRepo.getCardsByWordIds([])).toEqual([])
    })
  })

  describe('getDueCards', () => {
    beforeEach(async () => {
      await cardRepo.putCard(reviewed('late', 'en-th', -48))
      await cardRepo.putCard(reviewed('early', 'en-th', -1))
      await cardRepo.putCard(reviewed('exact', 'en-th', 0))
      await cardRepo.putCard(reviewed('future', 'en-th', 5))
      await cardRepo.putCard(reviewed('other-direction', 'th-en', -5))
    })

    it('returns cards due at or before now, most overdue first', async () => {
      const due = await cardRepo.getDueCards('en-th', NOW.getTime(), 10)
      expect(due.map((c) => c.wordId)).toEqual(['late', 'early', 'exact'])
    })

    it('only returns the requested direction', async () => {
      const due = await cardRepo.getDueCards('th-en', NOW.getTime(), 10)
      expect(due.map((c) => c.wordId)).toEqual(['other-direction'])
    })

    it('respects the limit, keeping the most overdue', async () => {
      const due = await cardRepo.getDueCards('en-th', NOW.getTime(), 2)
      expect(due.map((c) => c.wordId)).toEqual(['late', 'early'])
    })

    it('does not treat cards still in State.New as due', async () => {
      const fresh = toStoredCard('fresh', 'en-th', createEmptyCard(NOW))
      expect(fresh.state).toBe(State.New)
      await cardRepo.putCard(fresh)
      const due = await cardRepo.getDueCards('en-th', NOW.getTime(), 10)
      expect(due.map((c) => c.wordId)).not.toContain('fresh')
    })

    it('returns nothing when nothing is due', async () => {
      expect(await cardRepo.getDueCards('en-th', NOW.getTime() - 100 * HOUR, 10)).toEqual([])
    })
  })
})
