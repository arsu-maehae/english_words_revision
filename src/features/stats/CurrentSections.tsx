import BarChart from '../../components/charts/BarChart.tsx'
import ProportionBar from '../../components/charts/ProportionBar.tsx'
import { useT } from '../../i18n/index.ts'
import type { Stats } from '../../lib/stats/overview.ts'
import { Figure, Note, Section } from './Section.tsx'
import { useFormat } from './useFormat.ts'

/** The states of started cards. New ones are far more numerous: just a number. */
const STARTED = ['learning', 'young', 'mature'] as const

/** Cards by state, forecast and deck progress: how things stand now. */
export default function CurrentSections({
  stats,
  directions,
}: {
  stats: Stats
  /** How many study directions are switched on. */
  directions: number
}) {
  const t = useT()
  const format = useFormat()
  const { states, forecast, decks, awaiting } = stats
  const started = STARTED.reduce((sum, state) => sum + states[state], 0)
  const due = forecast.reduce((sum, count) => sum + count, 0)
  // The forecast starts today; today's number is perDay's last day.
  const today = stats.perDay.at(-1)?.day ?? 0

  return (
    <>
      <Section title={t('stats.states')}>
        <dl>
          <Figure label={t('stats.states.new')} value={format.number(states.new)} />
        </dl>
        <div className="space-y-3">
          {STARTED.map((state) => (
            <div key={state} className="space-y-1">
              <dl className="flex justify-between gap-3 text-sm">
                <dt>{t(`stats.states.${state}`)}</dt>
                <dd className="font-semibold tabular-nums">{format.number(states[state])}</dd>
              </dl>
              <ProportionBar
                total={started}
                parts={[{ value: states[state], color: 'var(--chart-single)' }]}
              />
            </div>
          ))}
        </div>
        <Note>{t('stats.states.note')}</Note>
        {directions > 1 && <Note>{t('stats.states.directions')}</Note>}
      </Section>

      <Section title={t('stats.forecast')}>
        <BarChart
          label={t('stats.forecast')}
          caption={t('stats.forecast.total', { count: format.number(due) })}
          hint={t('stats.chart.hint')}
          series={[{ name: t('stats.table.reviews'), color: 'var(--chart-single)' }]}
          bars={forecast.map((count, offset) => ({
            key: today + offset,
            label: format.day(today + offset),
            values: [count],
            summary: `${format.day(today + offset)}: ${format.reviews(count)}`,
          }))}
          columns={[t('stats.table.date'), t('stats.table.reviews')]}
          formatValue={format.number}
        />
        <Note>{t('stats.forecast.note')}</Note>
      </Section>

      <Section title={t('stats.decks')}>
        <ul aria-hidden="true" className="flex gap-4 text-sm">
          {(['seen', 'mature'] as const).map((part) => (
            <li key={part} className="flex items-center gap-1.5">
              <span className="size-3 rounded-sm" style={{ background: `var(--chart-${part})` }} />
              {t(`stats.decks.${part}`)}
            </li>
          ))}
        </ul>
        <ul className="space-y-3">
          {decks.map(({ deck, progress }) => (
            <li key={deck.id} className="space-y-1">
              <p className="text-sm font-medium break-words">{deck.name}</p>
              <ProportionBar
                total={progress.total}
                parts={[
                  { value: progress.seen, color: 'var(--chart-seen)' },
                  { value: progress.mature, color: 'var(--chart-mature)' },
                ]}
              />
              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {progress.total === 0
                  ? t('stats.decks.none')
                  : t('stats.decks.line', {
                      mature: format.number(progress.mature),
                      seen: format.number(progress.seen),
                      total: format.number(progress.total),
                    })}
              </p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t(awaiting === 1 ? 'home.awaitingOne' : 'home.awaiting', {
            count: format.number(awaiting),
          })}
        </p>
      </Section>
    </>
  )
}
