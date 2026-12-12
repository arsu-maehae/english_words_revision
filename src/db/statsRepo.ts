import type { ReviewHistory } from '../lib/stats/overview.ts'
import { tallyRetention } from '../lib/stats/activity.ts'
import { db } from './db.ts'

/**
 * The review history, cheaply: whole rows only from `from` on. Older rows are
 * read one at a time to count retention, and the streak needs just the times,
 * which come straight from the reviewedAt index.
 */
export function getReviewHistory(from: number): Promise<ReviewHistory> {
  return db.transaction('r', db.reviewLogs, async () => {
    const recent = await db.reviewLogs.where('reviewedAt').aboveOrEqual(from).toArray()
    const keys = await db.reviewLogs.orderBy('reviewedAt').keys()
    const older = { passed: 0, total: 0 }
    await db.reviewLogs
      .where('reviewedAt')
      .below(from)
      .each((log) => {
        const one = tallyRetention([log])
        older.passed += one.passed
        older.total += one.total
      })
    return { recent, times: keys.map(Number), older }
  })
}
