/**
 * The study day. Like Anki, a study day starts at 04:00 LOCAL time, so a
 * review at 01:00 still belongs to the previous day and "today's" limits do
 * not reset in the middle of a late-night session.
 *
 * All times are epoch milliseconds. Local time is the machine's timezone (what
 * the user's clock shows), so these functions use the local-time Date getters
 * and constructor. Days are counted on the calendar, not as 24h blocks, so a
 * daylight-saving change never shifts the 04:00 boundary.
 */
export const STUDY_DAY_START_HOUR = 4

/** 04:00 local on the calendar day of `date`'s year/month/day, shifted by `dayOffset` days. */
function boundary(date: Date, dayOffset: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + dayOffset,
    STUDY_DAY_START_HOUR,
    0,
    0,
    0,
  )
}

/** When the study day containing `now` began (04:00 local, at or before `now`). */
export function getStudyDayStart(now: number): number {
  const date = new Date(now)
  const today = boundary(date, 0)
  return (today.getTime() <= now ? today : boundary(date, -1)).getTime()
}

/** When the next study day begins: the first 04:00 local strictly after `now`. */
export function getNextStudyDayStart(now: number): number {
  return boundary(new Date(getStudyDayStart(now)), 1).getTime()
}

/**
 * "YYYY-MM-DD" of the calendar date on which the study day started, in local
 * time. 01:00 on 2 March is study day "2026-03-01".
 */
export function getStudyDayKey(now: number): string {
  const start = new Date(getStudyDayStart(now))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${String(start.getFullYear())}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`
}
