import BarChart from '../../components/charts/BarChart.tsx'
import CalendarHeatmap from '../../components/charts/CalendarHeatmap.tsx'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import { MIN_RETENTION_ANSWERS, retentionRate, type Tally } from '../../lib/stats/activity.ts'
import type { Stats } from '../../lib/stats/overview.ts'
import { formatDuration } from '../../lib/time/formatDuration.ts'
import { Figure, Note, Section } from './Section.tsx'
import { useFormat } from './useFormat.ts'

const BUTTONS = ['again', 'hard', 'good', 'easy'] as const

/** Today, streak, and the history charts: everything built from the review logs. */
export default function HistorySections({ stats }: { stats: Stats }) {
  const t = useT()
  const format = useFormat()
  const { today, streaks, perDay, calendar, retention } = stats

  const days = (count: number) =>
    t(count === 1 ? 'stats.streak.day' : 'stats.streak.days', { count: format.number(count) })
  const series = [
    { name: t('stats.series.new'), color: 'var(--chart-new)' },
    { name: t('stats.series.learning'), color: 'var(--chart-learning)' },
    { name: t('stats.series.review'), color: 'var(--chart-review)' },
  ]
  const monthTotal = perDay.reduce((sum, d) => sum + d.new + d.learning + d.review, 0)
  const calendarTotal = calendar.weeks.flat().reduce((sum, cell) => sum + (cell?.count ?? 0), 0)

  const retentionFigure = (labelKey: TranslationKey, tally: Tally) => {
    const rate = retentionRate(tally)
    return (
      <Figure
        label={t(labelKey)}
        value={
          rate === undefined
            ? t('stats.retention.none')
            : rate.toLocaleString(format.locale, { style: 'percent', maximumFractionDigits: 0 })
        }
        detail={
          rate === undefined
            ? t('stats.retention.need', {
                total: format.number(tally.total),
                min: MIN_RETENTION_ANSWERS,
              })
            : t('stats.retention.answers', {
                passed: format.number(tally.passed),
                total: format.number(tally.total),
              })
        }
      />
    )
  }

  return (
    <>
      <Section title={t('stats.today')}>
        <dl className="grid grid-cols-3 gap-3">
          <Figure label={t('stats.today.cards')} value={format.number(today.cards)} />
          <Figure
            label={t('stats.today.time')}
            value={formatDuration(today.timeMs, format.language)}
          />
          <Figure label={t('stats.today.new')} value={format.number(today.newCards)} />
        </dl>
        <h3 className="text-sm font-semibold">{t('stats.today.buttons')}</h3>
        <dl className="grid grid-cols-4 gap-3">
          {BUTTONS.map((button) => (
            <Figure
              key={button}
              label={t(`review.${button}`)}
              value={format.number(today.answers[button])}
            />
          ))}
        </dl>
      </Section>

      <Section title={t('stats.streak')}>
        <dl className="grid grid-cols-2 gap-3">
          <Figure label={t('stats.streak.current')} value={days(streaks.current)} />
          <Figure label={t('stats.streak.longest')} value={days(streaks.longest)} />
        </dl>
        <Note>{t('stats.streak.note')}</Note>
      </Section>

      <Section title={t('stats.reviews')}>
        <BarChart
          label={t('stats.reviews')}
          caption={t('stats.reviews.total', { count: format.number(monthTotal) })}
          hint={t('stats.chart.hint')}
          series={series}
          fromEnd
          bars={perDay.map((d) => ({
            key: d.day,
            label: format.day(d.day),
            values: [d.new, d.learning, d.review],
            summary: `${format.day(d.day)}: ${format.reviews(d.new + d.learning + d.review)} (${[
              d.new,
              d.learning,
              d.review,
            ]
              .map((value, i) => `${series[i]?.name ?? ''} ${format.number(value)}`)
              .join(', ')})`,
          }))}
          columns={[t('stats.table.date'), ...series.map((s) => s.name)]}
          formatValue={format.number}
        />
      </Section>

      <Section title={t('stats.calendar')}>
        <CalendarHeatmap
          calendar={calendar}
          label={t('stats.calendar')}
          caption={t('stats.calendar.total', { count: format.number(calendarTotal) })}
          hint={t('stats.chart.hint')}
          less={t('stats.calendar.less')}
          more={t('stats.calendar.more')}
          columns={[t('stats.table.date'), t('stats.table.reviews')]}
          locale={format.locale}
          describe={(day, count) => `${format.day(day)}: ${format.reviews(count)}`}
          formatDay={format.day}
          formatValue={format.number}
        />
      </Section>

      <Section title={t('stats.retention')}>
        <dl className="grid grid-cols-2 gap-3">
          {retentionFigure('stats.retention.month', retention.month)}
          {retentionFigure('stats.retention.all', retention.all)}
        </dl>
        <Note>{t('stats.retention.note')}</Note>
      </Section>
    </>
  )
}
