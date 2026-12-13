import { Rating, State } from 'ts-fsrs'
import { newStoredCard, rate, type SchedulerConfig } from '../lib/scheduler/scheduler.ts'
import { db } from './db.ts'
import * as reviewRepo from './reviewRepo.ts'
import { resetDatabase } from './test-utils.ts'

const NOW = new Date('2026-03-01T09:00:00.000Z').getTime()
const CONFIG: SchedulerConfig = { desiredRetention: 0.9, enableFuzz: false }

beforeEach(resetDatabase)

/** Set by the repository on every write. */
const anyTime = expect.any(Number) as number

describe('saveReview', () => {
  it('writes the card and its log, and returns the log id', async () => {
    const answer = rate(newStoredCard('3000-a-n', 'en-th', NOW), Rating.Good, NOW, CONFIG, 1500)
    const logId = await reviewRepo.saveReview(answer.card, answer.log)
    expect(await db.cards.get('3000-a-n:en-th')).toEqual({ ...answer.card, updatedAt: anyTime })
    expect(await db.reviewLogs.get(logId)).toEqual({
      ...answer.log,
      id: logId,
      syncId: `3000-a-n:en-th@${String(answer.log.reviewedAt)}`,
    })
    expect((await db.reviewLogs.get(logId))?.durationMs).toBe(1500)
    expect(await db.cards.count()).toBe(1)
    expect(await db.reviewLogs.count()).toBe(1)
  })

  it('is atomic: if the log cannot be written, the card is not saved either', async () => {
    const answer = rate(newStoredCard('3000-a-n', 'en-th', NOW), Rating.Good, NOW, CONFIG)
    // A log whose id collides with an existing row makes db.reviewLogs.add() fail.
    await db.reviewLogs.add({ ...answer.log, id: 7 })
    await expect(
      reviewRepo.saveReview(answer.card, { ...answer.log, id: 7 } as never),
    ).rejects.toThrow()
    expect(await db.cards.count()).toBe(0)
    expect(await db.reviewLogs.count()).toBe(1)
  })
})

describe('undoReview', () => {
  it('deletes the card and the log when the answer created the card', async () => {
    const answer = rate(newStoredCard('3000-a-n', 'en-th', NOW), Rating.Good, NOW, CONFIG)
    const logId = await reviewRepo.saveReview(answer.card, answer.log)
    await reviewRepo.undoReview({ cardId: answer.card.id, previousCard: undefined, logId })
    expect(await db.cards.count()).toBe(0)
    expect(await db.reviewLogs.count()).toBe(0)
  })

  it('puts the previous card back exactly, and deletes only that log', async () => {
    const first = rate(newStoredCard('3000-a-n', 'en-th', NOW), Rating.Good, NOW, CONFIG)
    const firstLogId = await reviewRepo.saveReview(first.card, first.log)
    const second = rate(first.card, Rating.Hard, NOW + 600_000, CONFIG)
    const secondLogId = await reviewRepo.saveReview(second.card, second.log)
    expect((await db.cards.get(first.card.id))?.reps).toBe(2)

    await reviewRepo.undoReview({
      cardId: first.card.id,
      previousCard: first.card,
      logId: secondLogId,
    })
    expect(await db.cards.get(first.card.id)).toEqual({ ...first.card, updatedAt: anyTime })
    expect((await db.cards.get(first.card.id))?.state).toBe(State.Learning)
    expect((await db.reviewLogs.toArray()).map((l) => l.id)).toEqual([firstLogId])
  })
})
