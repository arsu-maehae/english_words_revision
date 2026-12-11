import {
  getNextStudyDayStart,
  getStudyDayKey,
  getStudyDayStart,
  STUDY_DAY_START_HOUR,
} from './studyDay.ts'

/**
 * Every date here is built with the LOCAL-time constructor, and every
 * expectation is too, so the tests mean the same thing in any timezone.
 * (Also run with the TZ env var set to e.g. Asia/Bangkok, America/New_York, Pacific/Auckland.)
 */
const local = (y: number, month: number, d: number, h = 0, min = 0, s = 0, ms = 0) =>
  new Date(y, month - 1, d, h, min, s, ms).getTime()

describe('study day boundary at 04:00 local', () => {
  it('the boundary hour is 4', () => {
    expect(STUDY_DAY_START_HOUR).toBe(4)
  })

  it('03:59:59.999 still belongs to the previous day, 04:00 starts the new one', () => {
    expect(getStudyDayKey(local(2026, 3, 10, 3, 59, 59, 999))).toBe('2026-03-09')
    expect(getStudyDayKey(local(2026, 3, 10, 4, 0, 0, 0))).toBe('2026-03-10')
    expect(getStudyDayStart(local(2026, 3, 10, 3, 59, 59, 999))).toBe(local(2026, 3, 9, 4))
    expect(getStudyDayStart(local(2026, 3, 10, 4))).toBe(local(2026, 3, 10, 4))
  })

  it('midnight and 01:00 count toward the previous day', () => {
    expect(getStudyDayKey(local(2026, 3, 10, 0, 0))).toBe('2026-03-09')
    expect(getStudyDayKey(local(2026, 3, 10, 1, 0))).toBe('2026-03-09')
    expect(getStudyDayStart(local(2026, 3, 10, 0, 0))).toBe(local(2026, 3, 9, 4))
  })

  it('the rest of the day, up to 23:59, is the same study day', () => {
    for (const hour of [4, 9, 12, 18, 23]) {
      expect(getStudyDayKey(local(2026, 3, 10, hour, 30))).toBe('2026-03-10')
    }
    expect(getStudyDayKey(local(2026, 3, 10, 23, 59, 59, 999))).toBe('2026-03-10')
  })

  it('the next study day starts at the next 04:00', () => {
    expect(getNextStudyDayStart(local(2026, 3, 10, 3, 59))).toBe(local(2026, 3, 10, 4))
    expect(getNextStudyDayStart(local(2026, 3, 10, 4))).toBe(local(2026, 3, 11, 4))
    expect(getNextStudyDayStart(local(2026, 3, 10, 15))).toBe(local(2026, 3, 11, 4))
    expect(getNextStudyDayStart(local(2026, 3, 11, 0, 30))).toBe(local(2026, 3, 11, 4))
  })

  it('start <= now < next start, and the next start is the following day’s start', () => {
    for (const now of [
      local(2026, 1, 1, 0, 0),
      local(2026, 6, 15, 3, 59),
      local(2026, 6, 15, 4, 0),
      local(2026, 12, 31, 23, 59),
      local(2027, 2, 28, 12, 0),
    ]) {
      const start = getStudyDayStart(now)
      const next = getNextStudyDayStart(now)
      expect(start).toBeLessThanOrEqual(now)
      expect(next).toBeGreaterThan(now)
      expect(getStudyDayStart(next)).toBe(next)
      expect(getStudyDayStart(next - 1)).toBe(start)
      expect(getStudyDayKey(next)).not.toBe(getStudyDayKey(start))
    }
  })
})

describe('month and year boundaries', () => {
  it('00:30 on the 1st of a month is the last day of the previous month', () => {
    expect(getStudyDayKey(local(2026, 4, 1, 0, 30))).toBe('2026-03-31')
    expect(getStudyDayKey(local(2026, 4, 1, 4, 0))).toBe('2026-04-01')
    expect(getStudyDayStart(local(2026, 4, 1, 2))).toBe(local(2026, 3, 31, 4))
  })

  it('00:30 on 1 January is still 31 December of the previous year', () => {
    expect(getStudyDayKey(local(2027, 1, 1, 0, 30))).toBe('2026-12-31')
    expect(getStudyDayKey(local(2027, 1, 1, 4, 0))).toBe('2027-01-01')
  })

  it('the next study day rolls over the month and the year', () => {
    expect(getNextStudyDayStart(local(2026, 3, 31, 12))).toBe(local(2026, 4, 1, 4))
    expect(getNextStudyDayStart(local(2026, 12, 31, 12))).toBe(local(2027, 1, 1, 4))
    expect(getNextStudyDayStart(local(2027, 1, 1, 1))).toBe(local(2027, 1, 1, 4))
  })

  it('handles leap days', () => {
    expect(getStudyDayKey(local(2028, 3, 1, 1, 0))).toBe('2028-02-29')
    expect(getStudyDayKey(local(2027, 3, 1, 1, 0))).toBe('2027-02-28')
    expect(getNextStudyDayStart(local(2028, 2, 29, 10))).toBe(local(2028, 3, 1, 4))
  })

  it('zero-pads month and day', () => {
    expect(getStudyDayKey(local(2026, 1, 5, 10))).toBe('2026-01-05')
  })
})
