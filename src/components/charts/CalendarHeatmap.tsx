import { intensity, type Calendar } from '../../lib/stats/activity.ts'
import { dayAsUtcDate } from '../../lib/stats/days.ts'
import DataTable from './DataTable.tsx'
import { useChartSelection } from './useChartSelection.ts'
import { useWidth } from './useWidth.ts'

interface CalendarHeatmapProps {
  calendar: Calendar
  label: string
  /** The total, shown above the calendar. */
  caption: string
  /** Shown below the calendar until a day is picked out. */
  hint: string
  less: string
  more: string
  columns: readonly [string, string]
  /** BCP 47 locale for month and weekday names. */
  locale: string
  /** One day in words: "12 Mar: 30 reviews". */
  describe: (day: number, count: number) => string
  formatDay: (day: number) => string
  formatValue: (value: number) => string
}

const LEFT = 30
const TOP = 16
/** Room for a month name that starts over the last weeks. */
const RIGHT = 18
const GAP = 2
const fillOf = (level: number) => `var(--chart-cal-${String(level)})`

/**
 * One square per day, a column per week (Monday on top), darker for more
 * reviews. Arrow keys move by day (up, down) and by week (left, right).
 */
export default function CalendarHeatmap({
  calendar,
  label,
  caption,
  hint,
  less,
  more,
  columns,
  locale,
  describe,
  formatDay,
  formatValue,
}: CalendarHeatmapProps) {
  const [width, ref] = useWidth()
  const { active, select, hover, leave } = useChartSelection<number>()
  const days = calendar.weeks.flat().filter((cell) => cell !== null)
  const weekCount = calendar.weeks.length
  const size = Math.max(
    7,
    Math.min(22, Math.floor((width - LEFT - RIGHT - (weekCount - 1) * GAP) / weekCount)),
  )
  const step = size + GAP
  const name = (day: number, options: Intl.DateTimeFormatOptions) =>
    dayAsUtcDate(day).toLocaleDateString(locale, { ...options, timeZone: 'UTC' })

  // A month is named over the first week that starts in it, if there is room.
  const months: { week: number; text: string }[] = []
  let previousMonth = -1
  calendar.weeks.forEach((week, index) => {
    const monday = week[0]
    if (!monday) return
    const month = dayAsUtcDate(monday.day).getUTCMonth()
    if (month !== previousMonth) {
      const last = months.at(-1)
      // Too close to the label before it: that one was a stub of a month.
      if (last && index - last.week < 3) months.pop()
      months.push({ week: index, text: name(monday.day, { month: 'short' }) })
    }
    previousMonth = month
  })

  const picked = days.find((cell) => cell.day === active)
  const move = (event: React.KeyboardEvent) => {
    const delta = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key]
    const first = days[0]?.day ?? 0
    const last = days.at(-1)?.day ?? 0
    if (event.key === 'Escape') select(undefined)
    if (delta === undefined) return
    event.preventDefault()
    leave()
    select(Math.min(last, Math.max(first, (active ?? last - delta) + delta)))
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600 dark:text-slate-400">{caption}</p>
      <div
        ref={ref}
        role="group"
        aria-label={label}
        tabIndex={0}
        onKeyDown={move}
        onPointerLeave={leave}
        className="overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-indigo-600"
      >
        <svg
          width={LEFT + weekCount * step - GAP + RIGHT}
          height={TOP + 7 * step - GAP}
          aria-hidden="true"
          className="block"
        >
          {months.map(({ week, text }) => (
            <text
              key={week}
              x={LEFT + week * step}
              y={11}
              className="fill-slate-500 text-[11px] dark:fill-slate-400"
            >
              {text}
            </text>
          ))}
          {[0, 2, 4].map((weekday) => (
            <text
              key={weekday}
              x={0}
              y={TOP + weekday * step + size / 2 + 3}
              className="fill-slate-500 text-[10px] dark:fill-slate-400"
            >
              {/* 1970-01-05 (day 4) was a Monday. */}
              {name(4 + weekday, { weekday: 'short' })}
            </text>
          ))}
          {calendar.weeks.map((week, x) =>
            week.map(
              (cell, y) =>
                cell && (
                  <rect
                    key={cell.day}
                    data-day={cell.day}
                    data-level={intensity(cell.count, calendar.max)}
                    x={LEFT + x * step}
                    y={TOP + y * step}
                    width={size}
                    height={size}
                    rx={2}
                    style={{ fill: fillOf(intensity(cell.count, calendar.max)) }}
                    className={
                      cell.day === active ? 'stroke-slate-900 stroke-2 dark:stroke-white' : ''
                    }
                  />
                ),
            ),
          )}
          {/* What is tapped: the squares and the gaps between them. */}
          {calendar.weeks.map((week, x) =>
            week.map(
              (cell, y) =>
                cell && (
                  <rect
                    key={cell.day}
                    data-hit={cell.day}
                    x={LEFT + x * step - GAP / 2}
                    y={TOP + y * step - GAP / 2}
                    width={step}
                    height={step}
                    fill="transparent"
                    className="cursor-pointer"
                    onPointerEnter={(event) => {
                      hover(cell.day, event.pointerType)
                    }}
                    onClick={() => {
                      select(cell.day)
                    }}
                  >
                    <title>{describe(cell.day, cell.count)}</title>
                  </rect>
                ),
            ),
          )}
        </svg>
      </div>
      <p aria-live="polite" data-readout className="min-h-5 text-sm">
        {picked ? (
          describe(picked.day, picked.count)
        ) : (
          <span className="text-slate-500 dark:text-slate-400">{hint}</span>
        )}
      </p>
      <div className="flex items-center justify-end gap-1 text-xs text-slate-500 dark:text-slate-400">
        <span>{less}</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <span
            key={level}
            aria-hidden="true"
            className="size-3 rounded-sm"
            style={{ background: fillOf(level) }}
          />
        ))}
        <span>{more}</span>
      </div>
      <DataTable
        caption={label}
        columns={columns}
        rows={days
          .filter((cell) => cell.count > 0)
          .map((cell) => ({
            key: cell.day,
            cells: [formatDay(cell.day), formatValue(cell.count)],
          }))}
      />
    </div>
  )
}
