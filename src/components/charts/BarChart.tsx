import { axisTicks } from '../../lib/stats/ticks.ts'
import DataTable from './DataTable.tsx'
import { useChartSelection } from './useChartSelection.ts'
import { useWidth } from './useWidth.ts'

export interface Series {
  name: string
  /** A CSS colour, normally one of the --chart-* variables. */
  color: string
}

export interface Bar {
  key: number
  /** Short label for the axis. */
  label: string
  /** One value per series, stacked from the baseline up. */
  values: readonly number[]
  /** The whole bar in words, shown on hover and keyboard focus. */
  summary: string
}

interface BarChartProps {
  /** Names the chart for screen readers. */
  label: string
  /** The total, shown above the chart. */
  caption: string
  /** Shown below the chart until a bar is picked out. */
  hint: string
  series: readonly Series[]
  bars: readonly Bar[]
  /** Label every nth bar, counted from the end (`fromEnd`) or the start. */
  labelEvery?: number
  fromEnd?: boolean
  /** For the hidden table. */
  columns: readonly string[]
  formatValue: (value: number) => string
}

const HEIGHT = 180
const TOP = 8
const BOTTOM = 22
const LEFT = 36
const RIGHT = 14
const GAP = 2
const PLOT = HEIGHT - TOP - BOTTOM

/** A segment with rounded top corners and a square bottom. */
function roundedTop(x: number, y: number, width: number, height: number): string {
  const r = Math.min(4, width / 2, height)
  return [
    `M${String(x)} ${String(y + height)}`,
    `V${String(y + r)}`,
    `Q${String(x)} ${String(y)} ${String(x + r)} ${String(y)}`,
    `H${String(x + width - r)}`,
    `Q${String(x + width)} ${String(y)} ${String(x + width)} ${String(y + r)}`,
    `V${String(y + height)}Z`,
  ].join('')
}

/**
 * Vertical bars, stacked when there are several series. Arrow keys, hovering
 * and tapping read one bar at a time; the hidden table has all of them.
 */
export default function BarChart({
  label,
  caption,
  hint,
  series,
  bars,
  labelEvery = 7,
  fromEnd = false,
  columns,
  formatValue,
}: BarChartProps) {
  const [width, ref] = useWidth()
  const { active, select, hover, leave } = useChartSelection<number>()
  const totals = bars.map((bar) => bar.values.reduce((sum, value) => sum + value, 0))
  const ticks = axisTicks(Math.max(0, ...totals))
  const top = ticks.at(-1) ?? 1
  const band = (width - LEFT - RIGHT) / Math.max(1, bars.length)
  const barWidth = Math.min(24, Math.max(2, band - GAP))
  const y = (value: number) => TOP + PLOT - (value / top) * PLOT

  const move = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') select(undefined)
    const last = bars.length - 1
    const from = active ?? (fromEnd ? last : 0)
    const to =
      event.key === 'ArrowLeft'
        ? from - 1
        : event.key === 'ArrowRight'
          ? from + 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : undefined
    if (to === undefined) return
    event.preventDefault()
    leave()
    select(Math.min(last, Math.max(0, to)))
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
        className="rounded focus-visible:outline-2 focus-visible:outline-indigo-600"
      >
        <svg width={width} height={HEIGHT} aria-hidden="true" className="block max-w-full">
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={LEFT}
                x2={width - RIGHT}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--chart-grid)"
              />
              <text
                x={LEFT - 6}
                y={y(tick) + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400"
              >
                {formatValue(tick)}
              </text>
            </g>
          ))}
          {bars.map((bar, index) => {
            const x = LEFT + index * band + (band - barWidth) / 2
            const fromStart = fromEnd ? bars.length - 1 - index : index
            const highest = bar.values.findLastIndex((value) => value > 0)
            let below = 0
            return (
              <g key={bar.key}>
                {active === index && (
                  <rect
                    x={LEFT + index * band}
                    y={TOP}
                    width={band}
                    height={PLOT}
                    fill="var(--chart-grid)"
                  />
                )}
                {bar.values.map((value, i) => {
                  if (value <= 0) return null
                  const gap = below > 0 ? GAP : 0
                  const height = Math.max(1, (value / top) * PLOT - gap)
                  const segmentTop = y(below + value)
                  below += value
                  const color = series[i]?.color
                  return i === highest ? (
                    <path
                      key={i}
                      d={roundedTop(x, segmentTop, barWidth, height)}
                      style={{ fill: color }}
                    />
                  ) : (
                    <rect
                      key={i}
                      x={x}
                      y={segmentTop}
                      width={barWidth}
                      height={height}
                      style={{ fill: color }}
                    />
                  )
                })}
                {fromStart % labelEvery === 0 && (
                  <text
                    x={Math.min(x + barWidth / 2, width - 22)}
                    y={HEIGHT - 6}
                    textAnchor="middle"
                    className="fill-slate-500 text-[11px] dark:fill-slate-400"
                  >
                    {bar.label}
                  </text>
                )}
                <rect
                  data-bar={index}
                  x={LEFT + index * band}
                  y={TOP}
                  width={band}
                  height={PLOT}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerEnter={(event) => {
                    hover(index, event.pointerType)
                  }}
                  onClick={() => {
                    select(index)
                  }}
                >
                  <title>{bar.summary}</title>
                </rect>
              </g>
            )
          })}
        </svg>
      </div>
      <p aria-live="polite" data-readout className="min-h-10 text-sm">
        {active === undefined ? (
          <span className="text-slate-500 dark:text-slate-400">{hint}</span>
        ) : (
          bars[active]?.summary
        )}
      </p>
      {series.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {series.map(({ name, color }) => (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-3 rounded-sm"
                style={{ background: color }}
              />
              {name}
            </li>
          ))}
        </ul>
      )}
      <DataTable
        caption={label}
        columns={columns}
        rows={bars.map((bar) => ({
          key: bar.key,
          cells: [bar.label, ...bar.values.map(formatValue)],
        }))}
      />
    </div>
  )
}
