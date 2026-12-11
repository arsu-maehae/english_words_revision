import { Link } from 'react-router-dom'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import type { Deck, DeckCounts } from '../../types/deck.ts'

function Stat({
  label,
  value,
  highlight = false,
}: {
  label: string
  value: number
  highlight?: boolean
}) {
  const language = useUiLanguage()
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd
        className={[
          'text-lg font-semibold tabular-nums',
          highlight && value > 0 ? 'text-indigo-600 dark:text-indigo-400' : '',
        ].join(' ')}
      >
        {formatNumber(value, language)}
      </dd>
    </div>
  )
}

interface DeckCardProps {
  deck: Deck
  counts: DeckCounts
}

/** One deck on the Home page: its name, total / new / due, and a Study link. */
export default function DeckCard({ deck, counts }: DeckCardProps) {
  const t = useT()
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="min-w-0">
        <h3 className="font-medium">{deck.name}</h3>
        <dl className="mt-2 flex gap-6">
          <Stat label={t('home.stat.total')} value={counts.total} />
          <Stat label={t('home.stat.new')} value={counts.new} />
          <Stat label={t('home.stat.due')} value={counts.due} highlight />
        </dl>
      </div>
      <Link
        to={`/review/${deck.id}`}
        aria-label={t('home.studyDeck', { deck: deck.name })}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        {t('home.study')}
      </Link>
    </li>
  )
}
