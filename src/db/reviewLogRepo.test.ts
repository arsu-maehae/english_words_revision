import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { toStoredReviewLog } from './mappers.ts'
import * as reviewLogRepo from './reviewLogRepo.ts'
import { resetDatabase } from './test-utils.ts'

const DAY = 86_400_000
const START = new Date('2026-03-01T00:00:00.000Z')

function logAt(offsetMs: number, cardId = 'w:en-th') {
  const at = new Date(START.getTime() + offsetMs)
  const { log } = fsrs().next(createEmptyCard(at), at, Rating.Good)
  return toStoredReviewLog(cardId, log)
}

beforeEach(resetDatabase)

describe('reviewLogRepo', () => {
  it('assigns auto-increment ids', async () => {
    const a = await reviewLogRepo.add(logAt(0))
    const b = await reviewLogRepo.add(logAt(1000))
    expect(b).toBeGreaterThan(a)
  })

  it('stores the whole entry', async () => {
    const entry = logAt(5000, 'x:th-en')
    const id = await reviewLogRepo.add(entry)
    const [stored] = await reviewLogRepo.getByDateRange(0, Number.MAX_SAFE_INTEGER)
    expect(stored).toEqual({ ...entry, id, syncId: `x:th-en@${String(entry.reviewedAt)}` })
  })

  it('getByDateRange includes `from`, excludes `to`, and is ordered by time', async () => {
    await reviewLogRepo.add(logAt(2 * DAY))
    await reviewLogRepo.add(logAt(0))
    await reviewLogRepo.add(logAt(DAY))
    await reviewLogRepo.add(logAt(3 * DAY))

    const from = START.getTime() + 0
    const to = START.getTime() + 2 * DAY
    const logs = await reviewLogRepo.getByDateRange(from, to)
    expect(logs.map((l) => l.reviewedAt - START.getTime())).toEqual([0, DAY])
  })

  it('returns an empty list for an empty range', async () => {
    await reviewLogRepo.add(logAt(0))
    expect(
      await reviewLogRepo.getByDateRange(START.getTime() + DAY, START.getTime() + 2 * DAY),
    ).toEqual([])
  })
})

describe('getByCard', () => {
  it("returns one card's logs oldest first, and nothing for other cards", async () => {
    await reviewLogRepo.add(logAt(30, 'x:en-th'))
    await reviewLogRepo.add(logAt(10, 'y:en-th'))
    await reviewLogRepo.add(logAt(20, 'x:en-th'))
    const history = await reviewLogRepo.getByCard('x:en-th')
    expect(history.map((l) => l.reviewedAt - START.getTime())).toEqual([20, 30])
    expect(await reviewLogRepo.getByCard('nope')).toEqual([])
  })
})
