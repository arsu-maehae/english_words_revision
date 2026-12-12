import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import type { TodaySummary as Summary } from '../../lib/queue/todaySummary.ts'

function Figure({ label, value, accent }: { label: string; value: number; accent: string }) {
  const language = useUiLanguage()
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className={`text-2xl font-semibold tabular-nums ${accent}`}>
        {formatNumber(value, language)}
      </dd>
    </div>
  )
}

/**
 * The daily budget, shared by every deck: new cards left, reviews due and
 * cards studied today. The note makes clear that the per-deck numbers below
 * draw from this one budget.
 */
export default function TodaySummary({ summary }: { summary: Summary }) {
  const t = useT()
  return (
    <section
      aria-labelledby="today-heading"
      className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/40"
    >
      <h2 id="today-heading" className="text-xl font-semibold">
        {t('home.today')}
      </h2>
      <dl className="mt-3 flex gap-8">
        <Figure
          label={t('home.today.newLeft')}
          value={summary.newLeft}
          accent="text-blue-600 dark:text-blue-400"
        />
        <Figure
          label={t('home.today.reviewsDue')}
          value={summary.reviewsDue}
          accent="text-green-700 dark:text-green-400"
        />
        <Figure label={t('home.today.studied')} value={summary.studied} accent="" />
      </dl>
      <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{t('home.today.shared')}</p>
    </section>
  )
}
