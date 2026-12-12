import { State } from 'ts-fsrs'
import type { ReviewLogEntry } from '../../types/review.ts'
import { getStudyDayStart } from '../time/studyDay.ts'

export type UsageLog = Pick<ReviewLogEntry, 'cardId' | 'state' | 'reviewedAt' | 'durationMs'>

export interface DailyUsage {
  /** Card ids introduced today: a log row whose state was New. */
  introducedCards: ReadonlySet<string>
  /** Reviews done today: log rows whose state was Review. */
  reviewsDone: number
  /** Card ids answered today, each once however often it came round. */
  studiedCards: ReadonlySet<string>
  /** Time spent answering today (ms). Rows without a duration count as 0. */
  timeMs: number
}

/**
 * What has been used of today's budget. Only log rows from the current study
 * day (since 04:00 local) count, whatever the caller passes in.
 */
export function getDailyUsage(logs: readonly UsageLog[], now: number): DailyUsage {
  const dayStart = getStudyDayStart(now)
  const introducedCards = new Set<string>()
  const studiedCards = new Set<string>()
  let reviewsDone = 0
  let timeMs = 0
  for (const log of logs) {
    if (log.reviewedAt < dayStart) continue
    studiedCards.add(log.cardId)
    timeMs += log.durationMs ?? 0
    if (log.state === State.New) introducedCards.add(log.cardId)
    else if (log.state === State.Review) reviewsDone += 1
  }
  return { introducedCards, reviewsDone, studiedCards, timeMs }
}
