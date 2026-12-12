/**
 * Study days as whole numbers, for counting. A study day starts at 04:00 local
 * time (see lib/time/studyDay). Its number is that calendar date counted in
 * days since 1970-01-01, so consecutive days differ by exactly 1 whatever the
 * timezone or daylight-saving changes.
 */
import { getStudyDayStart, STUDY_DAY_START_HOUR } from '../time/studyDay.ts'

const DAY_MS = 86_400_000

/** The study day that `time` (epoch ms) falls in. */
export function studyDayNumber(time: number): number {
  const start = new Date(getStudyDayStart(time))
  return Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) / DAY_MS
}

/** When study day `day` begins: 04:00 local (epoch ms). */
export function studyDayBegins(day: number): number {
  const date = dayAsUtcDate(day)
  return new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    STUDY_DAY_START_HOUR,
  ).getTime()
}

/** The calendar date of a study day, as midnight UTC: format it with `timeZone: 'UTC'`. */
export const dayAsUtcDate = (day: number): Date => new Date(day * DAY_MS)

/** 0 = Monday ... 6 = Sunday. (Day 0, 1970-01-01, was a Thursday.) */
export const weekdayOf = (day: number): number => (((day + 3) % 7) + 7) % 7
