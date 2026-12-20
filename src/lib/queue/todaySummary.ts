import { State } from 'ts-fsrs'
import type { StoredCard } from '../../types/card.ts'
import type { Settings } from '../../types/settings.ts'
import { getNextStudyDayStart } from '../time/studyDay.ts'
import { getDailyUsage, type UsageLog } from './dailyUsage.ts'

export interface TodaySummary {
  /** New cards still allowed today. The budget is shared by every deck. */
  newLeft: number
  /**
   * Cards waiting for review today, within the review budget that is left:
   * learning cards due now plus review cards due before the next 04:00.
   */
  reviewsDue: number
  /** Cards answered today, each counted once. */
  studied: number
}

/**
 * The global "Today" numbers: the daily budget is shared by all decks, so this
 * looks at every card and every log of the study day, not at one deck.
 */
export function getTodaySummary(input: {
  cards: readonly StoredCard[]
  settings: Pick<Settings, 'newCardsPerDay' | 'maxReviewsPerDay' | 'directions'>
  todayLogs: readonly UsageLog[]
  /** Ignored words: not waiting for review. What was studied today still counts. */
  ignored?: ReadonlySet<string>
  /**
   * Whether a word is in the loaded vocabulary. A card for a word that is not
   * (progress synced from a device with an optional data pack this one lacks)
   * cannot be studied here, so it is not waiting for review. Without it every
   * card counts. What was studied today counts either way: it is history.
   */
  isLoaded?: (wordId: string) => boolean
  now: number
}): TodaySummary {
  const { cards, settings, todayLogs, now } = input
  const usage = getDailyUsage(todayLogs, now)
  const nextDayStart = getNextStudyDayStart(now)

  let learningDue = 0
  let reviewDue = 0
  for (const card of cards) {
    if (!settings.directions.includes(card.direction)) continue
    if (input.ignored?.has(card.wordId) === true) continue
    if (input.isLoaded?.(card.wordId) === false) continue
    if (card.state === State.Learning || card.state === State.Relearning) {
      if (card.due <= now) learningDue += 1
    } else if (card.state === State.Review && card.due < nextDayStart) {
      reviewDue += 1
    }
  }
  const reviewsAllowed = Math.max(0, settings.maxReviewsPerDay - usage.reviewsDone)
  return {
    newLeft: Math.max(0, settings.newCardsPerDay - usage.introducedCards.size),
    reviewsDue: learningDue + Math.min(reviewDue, reviewsAllowed),
    studied: usage.studiedCards.size,
  }
}
