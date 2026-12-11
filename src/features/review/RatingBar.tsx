import { Rating, type Grade } from 'ts-fsrs'
import { useT, useUiLanguage, type TranslationKey } from '../../i18n/index.ts'
import { formatInterval } from '../../lib/scheduler/formatInterval.ts'
import type { IntervalPreview } from '../../lib/scheduler/scheduler.ts'

const BUTTONS: { grade: Grade; label: TranslationKey; key: string; color: string }[] = [
  { grade: Rating.Again, label: 'review.again', key: '1', color: 'bg-red-700 hover:bg-red-800' },
  {
    grade: Rating.Hard,
    label: 'review.hard',
    key: '2',
    color: 'bg-orange-700 hover:bg-orange-800',
  },
  { grade: Rating.Good, label: 'review.good', key: '3', color: 'bg-green-700 hover:bg-green-800' },
  { grade: Rating.Easy, label: 'review.easy', key: '4', color: 'bg-blue-700 hover:bg-blue-800' },
]

interface RatingBarProps {
  intervals: IntervalPreview | undefined
  /** The buttons are disabled until the answer has been revealed. */
  enabled: boolean
  onRate: (grade: Grade) => void
}

/**
 * Again / Hard / Good / Easy, each with the interval it would give. Fixed to
 * the bottom of the screen on mobile (above the safe area), in the page flow
 * from the md breakpoint up. Key hints show on desktop only.
 */
export default function RatingBar({ intervals, enabled, onRate }: RatingBarProps) {
  const t = useT()
  const language = useUiLanguage()
  return (
    <div
      role="group"
      aria-label={t('review.ratings')}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 dark:border-slate-800 dark:bg-slate-900/95 md:dark:bg-transparent"
    >
      <div className="mx-auto grid max-w-3xl grid-cols-4 gap-2">
        {BUTTONS.map(({ grade, label, key, color }) => (
          <button
            key={grade}
            type="button"
            data-rating={grade}
            disabled={!enabled}
            onClick={() => {
              onRate(grade)
            }}
            className={[
              'flex min-h-14 flex-col items-center justify-center rounded-xl px-1 py-2 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40',
              color,
            ].join(' ')}
          >
            <span className="text-base font-semibold">{t(label)}</span>
            <span className="text-xs tabular-nums opacity-90">
              {intervals === undefined ? ' ' : formatInterval(intervals[grade], language)}
            </span>
            <kbd className="mt-0.5 hidden rounded bg-white/20 px-1.5 text-[10px] md:inline">
              {key}
            </kbd>
          </button>
        ))}
      </div>
    </div>
  )
}
