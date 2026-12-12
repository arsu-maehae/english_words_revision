import { Link } from 'react-router-dom'
import { CloseIcon, UndoIcon } from '../../components/icons.tsx'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import type { QueueKind } from '../../lib/queue/buildQueue.ts'

interface SessionHeaderProps {
  deckName: string
  remaining: { new: number; learning: number; review: number }
  /** Answers given in this session (not undone). */
  answers: number
  /** Which count the card on screen belongs to; it is underlined, as in Anki. */
  currentKind: QueueKind | undefined
  canUndo: boolean
  /** False when there is nothing to study, so there could never be anything to undo. */
  showUndo: boolean
  onUndo: () => void
}

function Count({
  label,
  value,
  color,
  active,
}: {
  label: string
  value: number
  color: string
  active: boolean
}) {
  const language = useUiLanguage()
  return (
    <div className="flex flex-col items-center">
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <span
        className={[
          'text-lg font-semibold tabular-nums',
          color,
          active ? 'underline decoration-2 underline-offset-4' : '',
        ].join(' ')}
      >
        {formatNumber(value, language)}
      </span>
    </div>
  )
}

/** Deck name, undo, the remaining counts (blue / red / green) and a progress bar. */
export default function SessionHeader({
  deckName,
  remaining,
  answers,
  currentKind,
  canUndo,
  showUndo,
  onUndo,
}: SessionHeaderProps) {
  const t = useT()
  const total = answers + remaining.new + remaining.learning + remaining.review
  const percent = total === 0 ? 0 : Math.round((answers / total) * 100)
  return (
    <header className="space-y-3">
      {/* Equal side columns keep the deck name centred, whatever the buttons measure. */}
      <div className="grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2">
        <Link
          to="/"
          aria-label={t('review.leave')}
          className="inline-flex size-11 items-center justify-center justify-self-start rounded-full text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <CloseIcon />
        </Link>
        <h1 className="min-w-0 truncate text-center text-base font-medium">{deckName}</h1>
        {showUndo && (
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label={t('review.undo')}
            title={t('review.undoTooltip')}
            className="inline-flex h-12 min-w-12 items-center justify-center gap-1.5 justify-self-end rounded-full text-slate-600 hover:bg-slate-200 disabled:opacity-30 sm:h-11 sm:px-4 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <UndoIcon />
            <span className="hidden text-sm font-medium sm:inline">{t('review.undo')}</span>
          </button>
        )}
      </div>
      <div className="flex justify-center gap-8">
        <Count
          label={t('home.stat.new')}
          value={remaining.new}
          color="text-blue-600 dark:text-blue-400"
          active={currentKind === 'new'}
        />
        <Count
          label={t('home.stat.learning')}
          value={remaining.learning}
          color="text-red-600 dark:text-red-400"
          active={currentKind === 'learning'}
        />
        <Count
          label={t('home.stat.review')}
          value={remaining.review}
          color="text-green-700 dark:text-green-400"
          active={currentKind === 'review'}
        />
      </div>
      <div
        role="progressbar"
        aria-label={t('review.progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
      >
        <div
          className="h-full rounded-full bg-indigo-600 transition-[width] motion-reduce:transition-none dark:bg-indigo-400"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </header>
  )
}
