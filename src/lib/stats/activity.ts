/**
 * Statistics about past reviews. All pure: they take log rows (or just their
 * times) and `now`. Ignored words are included here: their history happened.
 */
import { Rating, State } from 'ts-fsrs'
import type { ReviewLogEntry } from '../../types/review.ts'
import { studyDayNumber, weekdayOf } from './days.ts'

export type LogRow = Pick<
  ReviewLogEntry,
  'cardId' | 'state' | 'rating' | 'reviewedAt' | 'durationMs'
>

// --- Today -------------------------------------------------------------------

export interface TodayStats {
  /** Cards answered today, each counted once. */
  cards: number
  timeMs: number
  /** Cards seen for the first time today. */
  newCards: number
  /** Answers by button. */
  answers: { again: number; hard: number; good: number; easy: number }
}

export function todayStats(logs: readonly LogRow[], now: number): TodayStats {
  const today = studyDayNumber(now)
  const cards = new Set<string>()
  const newCards = new Set<string>()
  const answers = { again: 0, hard: 0, good: 0, easy: 0 }
  let timeMs = 0
  for (const log of logs) {
    if (studyDayNumber(log.reviewedAt) !== today) continue
    cards.add(log.cardId)
    if (log.state === State.New) newCards.add(log.cardId)
    timeMs += log.durationMs ?? 0
    if (log.rating === Rating.Again) answers.again += 1
    else if (log.rating === Rating.Hard) answers.hard += 1
    else if (log.rating === Rating.Good) answers.good += 1
    else if (log.rating === Rating.Easy) answers.easy += 1
  }
  return { cards: cards.size, timeMs, newCards: newCards.size, answers }
}

// --- Streak ------------------------------------------------------------------

export interface Streaks {
  /**
   * Study days in a row, ending today, or yesterday if today has no review yet
   * (the streak is still alive until the day is over).
   */
  current: number
  longest: number
}

export function streaks(reviewTimes: readonly number[], now: number): Streaks {
  const days = [...new Set(reviewTimes.map(studyDayNumber))].sort((a, b) => a - b)
  let longest = 0
  let run = 0
  let previous: number | undefined
  for (const day of days) {
    run = previous !== undefined && day === previous + 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = day
  }
  const today = studyDayNumber(now)
  const alive = previous === today || previous === today - 1
  return { current: alive ? run : 0, longest }
}

// --- Reviews per day ---------------------------------------------------------

export interface DayAnswers {
  day: number
  /** Answers by the card's state before the answer. */
  new: number
  learning: number
  review: number
}

/** The last `length` study days, oldest first, ending today. */
export function reviewsPerDay(logs: readonly LogRow[], now: number, length = 30): DayAnswers[] {
  const first = studyDayNumber(now) - length + 1
  const days: DayAnswers[] = Array.from({ length }, (_, i) => ({
    day: first + i,
    new: 0,
    learning: 0,
    review: 0,
  }))
  for (const log of logs) {
    const bucket = days[studyDayNumber(log.reviewedAt) - first]
    if (!bucket) continue
    if (log.state === State.New) bucket.new += 1
    else if (log.state === State.Review) bucket.review += 1
    else bucket.learning += 1
  }
  return days
}

// --- Activity calendar -------------------------------------------------------

export const CALENDAR_WEEKS = 26

export interface CalendarDay {
  day: number
  count: number
}

export interface Calendar {
  /** Oldest week first; each has 7 entries, Monday first. Days after today are null. */
  weeks: (CalendarDay | null)[][]
  /** The busiest day's count. */
  max: number
}

/** The first day the calendar shows: the Monday `weeks - 1` weeks before this week's. */
export function calendarStart(now: number, weeks = CALENDAR_WEEKS): number {
  const today = studyDayNumber(now)
  return today - weekdayOf(today) - 7 * (weeks - 1)
}

export function activityCalendar(
  logs: readonly Pick<LogRow, 'reviewedAt'>[],
  now: number,
  weeks = CALENDAR_WEEKS,
): Calendar {
  const today = studyDayNumber(now)
  const start = calendarStart(now, weeks)
  const counts = new Map<number, number>()
  for (const log of logs) {
    const day = studyDayNumber(log.reviewedAt)
    if (day >= start && day <= today) counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return {
    weeks: Array.from({ length: weeks }, (_, week) =>
      Array.from({ length: 7 }, (_, weekday) => {
        const day = start + week * 7 + weekday
        return day > today ? null : { day, count: counts.get(day) ?? 0 }
      }),
    ),
    max: Math.max(0, ...counts.values()),
  }
}

/** 0 for no reviews, else 1-4 by quarter of the busiest day. */
export function intensity(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) return 0
  return Math.min(4, Math.ceil((count / max) * 4)) as 1 | 2 | 3 | 4
}

// --- True retention ----------------------------------------------------------

/** Fewer answers than this say too little to show a percentage. */
export const MIN_RETENTION_ANSWERS = 20

export interface Tally {
  /** Answers on review cards not rated Again. */
  passed: number
  /** All answers on review cards. */
  total: number
}

export function tallyRetention(logs: readonly Pick<LogRow, 'state' | 'rating'>[]): Tally {
  let passed = 0
  let total = 0
  for (const log of logs) {
    if (log.state !== State.Review) continue
    total += 1
    if (log.rating !== Rating.Again) passed += 1
  }
  return { passed, total }
}

/** The share remembered, or undefined while there is not enough to go on. */
export function retentionRate({ passed, total }: Tally): number | undefined {
  return total < MIN_RETENTION_ANSWERS ? undefined : passed / total
}
