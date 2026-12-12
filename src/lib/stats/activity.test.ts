import { Rating, State } from 'ts-fsrs'
import {
  activityCalendar,
  calendarStart,
  intensity,
  retentionRate,
  reviewsPerDay,
  streaks,
  tallyRetention,
  todayStats,
  type LogRow,
} from './activity.ts'
import { dayAsUtcDate, studyDayBegins, studyDayNumber, weekdayOf } from './days.ts'

/** Local-time constructor, so the tests mean the same in every timezone. */
const local = (month: number, day: number, hour = 12, minute = 0) =>
  new Date(2026, month - 1, day, hour, minute).getTime()
const NOW = local(3, 11) // Wednesday 11 March 2026, noon
const iso = (day: number) => dayAsUtcDate(day).toISOString().slice(0, 10)

const log = (reviewedAt: number, patch: Partial<LogRow> = {}): LogRow => ({
  cardId: 'a:en-th',
  state: State.Review,
  rating: Rating.Good,
  reviewedAt,
  ...patch,
})

describe('study day numbers', () => {
  it('change at 04:00, not at midnight', () => {
    expect(studyDayNumber(local(3, 11, 3, 59))).toBe(studyDayNumber(local(3, 10, 12)))
    expect(studyDayNumber(local(3, 11, 4, 0))).toBe(studyDayNumber(local(3, 10, 12)) + 1)
    expect(iso(studyDayNumber(local(3, 11, 1)))).toBe('2026-03-10')
  })

  it('are consecutive through a whole year, daylight saving included', () => {
    for (let day = 1; day < 365; day += 1) {
      const a = studyDayNumber(new Date(2026, 0, day, 12).getTime())
      const b = studyDayNumber(new Date(2026, 0, day + 1, 12).getTime())
      expect(b - a).toBe(1)
    }
  })

  it('go back and forth with their 04:00 start', () => {
    const day = studyDayNumber(NOW)
    expect(studyDayBegins(day)).toBe(local(3, 11, 4))
    expect(studyDayNumber(studyDayBegins(day))).toBe(day)
    expect(studyDayNumber(studyDayBegins(day) - 1)).toBe(day - 1)
  })

  it('know their weekday, Monday first', () => {
    expect(weekdayOf(studyDayNumber(local(3, 9)))).toBe(0)
    expect(weekdayOf(studyDayNumber(local(3, 15)))).toBe(6)
  })
})

describe('todayStats', () => {
  it('counts cards once, sums time, and counts answers by button', () => {
    const stats = todayStats(
      [
        log(local(3, 11, 5), { state: State.New, rating: Rating.Again, durationMs: 4000 }),
        log(local(3, 11, 6), { state: State.Learning, rating: Rating.Good, durationMs: 1000 }),
        log(local(3, 11, 7), { cardId: 'b:en-th', rating: Rating.Hard }),
        log(local(3, 11, 8), { cardId: 'c:en-th', rating: Rating.Easy }),
        log(local(3, 11, 3), { cardId: 'late-last-night' }), // yesterday's study day
      ],
      NOW,
    )
    expect(stats).toEqual({
      cards: 3,
      timeMs: 5000,
      newCards: 1,
      answers: { again: 1, hard: 1, good: 1, easy: 1 },
    })
  })
})

describe('streaks', () => {
  it('counts days in a row ending today', () => {
    const times = [local(3, 9), local(3, 10), local(3, 10, 13), local(3, 11)]
    expect(streaks(times, NOW)).toEqual({ current: 3, longest: 3 })
  })

  it('is still alive with nothing today if yesterday has a review', () => {
    expect(streaks([local(3, 9), local(3, 10)], NOW)).toEqual({ current: 2, longest: 2 })
  })

  it('ends after a day without reviews, and remembers the longest run', () => {
    const times = [local(3, 1), local(3, 2), local(3, 3), local(3, 4), local(3, 9)]
    expect(streaks(times, NOW)).toEqual({ current: 0, longest: 4 })
    expect(streaks([], NOW)).toEqual({ current: 0, longest: 0 })
  })

  it('counts a 01:00 review for the day before (04:00 boundary)', () => {
    // 01:00 on the 11th belongs to the 10th: with the 10th at noon that is one day, not two.
    expect(streaks([local(3, 10), local(3, 11, 1)], NOW).current).toBe(1)
    // At 02:00 on the 12th it is still the 11th, so the 10th was only yesterday.
    expect(streaks([local(3, 10)], local(3, 12, 2)).current).toBe(1)
    expect(streaks([local(3, 10)], local(3, 12, 4)).current).toBe(0)
  })
})

describe('reviewsPerDay', () => {
  it('buckets answers by day and by the state before the answer', () => {
    const days = reviewsPerDay(
      [
        log(local(3, 11), { state: State.New }),
        log(local(3, 11), { state: State.Learning }),
        log(local(3, 11), { state: State.Relearning }),
        log(local(3, 10), { state: State.Review }),
        log(local(1, 1)), // too old
      ],
      NOW,
    )
    expect(days).toHaveLength(30)
    expect(iso(days[0]?.day ?? 0)).toBe('2026-02-10')
    expect(days.at(-1)).toMatchObject({ new: 1, learning: 2, review: 0 })
    expect(days.at(-2)).toMatchObject({ new: 0, learning: 0, review: 1 })
    expect(days.reduce((n, d) => n + d.new + d.learning + d.review, 0)).toBe(4)
  })
})

describe('activityCalendar', () => {
  it('is 26 Monday-first weeks ending with the current one', () => {
    const calendar = activityCalendar([], NOW)
    expect(calendar.weeks).toHaveLength(26)
    expect(calendar.weeks.every((week) => week.length === 7)).toBe(true)
    expect(calendar.weeks.every((week) => weekdayOf(week[0]?.day ?? -1) === 0)).toBe(true)
    expect(iso(calendarStart(NOW))).toBe('2025-09-15')
    // Wednesday: Monday to Wednesday exist, Thursday to Sunday are still to come.
    const last = calendar.weeks.at(-1) ?? []
    expect(last.map((d) => (d ? iso(d.day) : null))).toEqual([
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      null,
      null,
      null,
      null,
    ])
  })

  it('counts reviews per day and finds the busiest', () => {
    const calendar = activityCalendar(
      [log(local(3, 11)), log(local(3, 11)), log(local(3, 9)), log(local(3, 9, 2))],
      NOW,
    )
    expect(calendar.max).toBe(2)
    expect(calendar.weeks.at(-1)?.[0]?.count).toBe(1)
    expect(calendar.weeks.at(-1)?.[2]?.count).toBe(2)
    expect(calendar.weeks.at(-2)?.[6]?.count).toBe(1) // 02:00 Monday is still Sunday
  })

  it('grades intensity by quarter of the busiest day', () => {
    expect([0, 1, 25, 26, 50, 75, 76, 100].map((n) => intensity(n, 100))).toEqual([
      0, 1, 1, 2, 2, 3, 4, 4,
    ])
    expect(intensity(1, 1)).toBe(4)
    expect(intensity(0, 0)).toBe(0)
  })
})

describe('true retention', () => {
  const answers = (again: number, good: number) => [
    ...Array.from({ length: again }, () => log(NOW, { rating: Rating.Again })),
    ...Array.from({ length: good }, () => log(NOW, { rating: Rating.Hard })),
  ]

  it('counts only review-state answers, and Again as forgotten', () => {
    const rows = [
      ...answers(2, 18),
      log(NOW, { state: State.New, rating: Rating.Again }),
      log(NOW, { state: State.Learning }),
    ]
    expect(tallyRetention(rows)).toEqual({ passed: 18, total: 20 })
    expect(retentionRate(tallyRetention(rows))).toBe(0.9)
  })

  it('needs at least 20 answers', () => {
    expect(retentionRate(tallyRetention(answers(0, 19)))).toBeUndefined()
    expect(retentionRate(tallyRetention(answers(0, 20)))).toBe(1)
  })
})
