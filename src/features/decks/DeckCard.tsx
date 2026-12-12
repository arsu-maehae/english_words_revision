import { useId } from 'react'
import { Link } from 'react-router-dom'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import type { QueueCounts } from '../../lib/queue/buildQueue.ts'
import type { Deck } from '../../types/deck.ts'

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
  /** Words in the deck, not counting ignored ones. */
  total: number
  /** What today's session holds (limited), from buildQueue. */
  today: QueueCounts
  /** Given for the user's own decks only. */
  onRename?: () => void
  onDelete?: () => void
}

const small = 'min-h-11 text-sm font-medium text-slate-600 underline dark:text-slate-400'

/**
 * One deck on the Home page: today's new / learning / review counts, the
 * deck's total words, and how many words are still waiting for a translation.
 */
export default function DeckCard({ deck, total, today, onRename, onDelete }: DeckCardProps) {
  const t = useT()
  const language = useUiLanguage()
  const awaiting = today.awaitingTranslation
  // Nothing to study only because nothing is translated yet. An empty deck, or one
  // whose words are all ignored, keeps Study: the review screen says why.
  const untranslated = total > 0 && awaiting === total
  const whyId = useId()
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="min-w-0">
        <h3 className="font-medium break-words">{deck.name}</h3>
        {'description' in deck && deck.description !== '' && (
          <p className="text-sm break-words text-slate-600 dark:text-slate-400">
            {deck.description}
          </p>
        )}
        <dl className="mt-2 flex gap-6">
          <Stat label={t('home.stat.total')} value={total} />
          <Stat label={t('home.stat.new')} value={today.new} highlight />
          <Stat label={t('home.stat.learning')} value={today.learning} highlight />
          <Stat label={t('home.stat.review')} value={today.review} highlight />
        </dl>
        {awaiting > 0 && (
          <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
            {t(awaiting === 1 ? 'home.awaitingOne' : 'home.awaiting', {
              count: formatNumber(awaiting, language),
            })}
          </p>
        )}
        {today.ignored > 0 && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('home.ignored', { count: formatNumber(today.ignored, language) })}
          </p>
        )}
        {onRename && onDelete && (
          <div className="mt-1 flex gap-4">
            <Link
              to={`/browse?deck=${deck.id}`}
              aria-label={t('deck.wordsOf', { deck: deck.name })}
              className={[small, 'inline-flex items-center'].join(' ')}
            >
              {t('deck.words')}
            </Link>
            <button
              type="button"
              aria-label={t('deck.renameDeck', { deck: deck.name })}
              onClick={onRename}
              className={small}
            >
              {t('deck.rename')}
            </button>
            <button
              type="button"
              aria-label={t('deck.deleteDeck', { deck: deck.name })}
              onClick={onDelete}
              className={small}
            >
              {t('deck.delete')}
            </button>
          </div>
        )}
      </div>
      {untranslated ? (
        // Looks and reads as unavailable, but can still be reached with Tab to hear why.
        <>
          <button
            type="button"
            aria-disabled="true"
            aria-label={t('home.translatingDeck', { deck: deck.name })}
            aria-describedby={whyId}
            title={t('home.translatingWhy')}
            className="cursor-default rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-medium text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
          >
            {t('home.translating')}
          </button>
          <span id={whyId} className="sr-only">
            {t('home.translatingWhy')}
          </span>
        </>
      ) : (
        <Link
          data-study
          to={`/review/${deck.id}`}
          aria-label={t('home.studyDeck', { deck: deck.name })}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {t('home.study')}
        </Link>
      )}
    </li>
  )
}
