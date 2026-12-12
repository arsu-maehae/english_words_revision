import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { formatDuration } from '../../lib/time/formatDuration.ts'
import { timeUntil } from '../../lib/time/timeUntil.ts'
import type { SessionPhase } from './useReviewSession.ts'

interface SessionEndProps {
  phase: Exclude<SessionPhase, 'card'>
  /** Today's totals from the saved review logs, so they survive a reload. */
  today: { cards: number; timeMs: number }
  /** Cards answered since this screen was opened. */
  sessionCards: number
  /** Time until the next learning card is due. Only for `wait`. */
  waitMs: number
  awaitingTranslation: number
  /** The deck has no words at all (a new custom deck). */
  noWords: boolean
  /** Every word of the deck is ignored. */
  allIgnored: boolean
  /** Every word of the deck is still awaiting translation. */
  allUntranslated: boolean
  onStudyNow: () => void
}

const primaryButton =
  'rounded-xl bg-indigo-600 px-6 py-3 text-base font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600'

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col items-center">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

/** The screens that replace the card: come back later, session complete, and empty. */
export default function SessionEnd({
  phase,
  today,
  sessionCards,
  waitMs,
  awaitingTranslation,
  noWords,
  allIgnored,
  allUntranslated,
  onStudyNow,
}: SessionEndProps) {
  const t = useT()
  const language = useUiLanguage()
  // The card and its buttons are gone once the session is over: put focus on what
  // replaced them. Not when the screen is what the deck opened with.
  const heading = useRef<HTMLHeadingElement>(null)
  const finished = sessionCards > 0
  useEffect(() => {
    if (finished) heading.current?.focus()
  }, [phase, finished])
  const emptyReason = noWords
    ? 'noWords'
    : allIgnored
      ? 'allIgnored'
      : allUntranslated
        ? 'untranslated'
        : 'nothing'

  const cardCount = (count: number) =>
    t(count === 1 ? 'review.cardCountOne' : 'review.cardCount', {
      count: formatNumber(count, language),
    })
  const summary = today.cards > 0 && (
    <div className="space-y-2">
      <dl className="flex flex-wrap justify-center gap-x-10 gap-y-3">
        <Figure label={t('review.done.today')} value={cardCount(today.cards)} />
        <Figure label={t('review.done.time')} value={formatDuration(today.timeMs, language)} />
      </dl>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {t('review.done.session', { cards: cardCount(sessionCards) })}
      </p>
    </div>
  )
  const awaiting = awaitingTranslation > 0 && (
    <p className="text-sm text-amber-700 dark:text-amber-400">
      {t(awaitingTranslation === 1 ? 'home.awaitingOne' : 'home.awaiting', {
        count: formatNumber(awaitingTranslation, language),
      })}
    </p>
  )
  const home = (
    <Link to="/" className="text-sm font-medium text-indigo-600 underline dark:text-indigo-400">
      {t('review.backHome')}
    </Link>
  )

  let body: ReactNode
  if (phase === 'wait') {
    const next = timeUntil(waitMs)
    body = (
      <>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold">
          {t(next.unit === 'h' ? 'review.wait.hours' : 'review.wait.minutes', {
            count: formatNumber(next.count, language),
          })}
        </h2>
        <p className="text-slate-600 dark:text-slate-400">{t('review.wait.body')}</p>
        <button type="button" className={primaryButton} onClick={onStudyNow}>
          {t('review.wait.studyNow')}
        </button>
        {summary}
        {awaiting}
      </>
    )
  } else if (phase === 'done') {
    body = (
      <>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold">
          {t('review.done.title')}
        </h2>
        {summary}
        <p className="text-slate-600 dark:text-slate-400">{t('review.done.finished')}</p>
        {awaiting}
      </>
    )
  } else {
    body = (
      <>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold">
          {t(`review.empty.${emptyReason}Title`)}
        </h2>
        <p className="max-w-md text-slate-600 dark:text-slate-400">
          {t(`review.empty.${emptyReason}Body`)}
        </p>
        {awaiting}
      </>
    )
  }

  return (
    <section className="flex min-h-72 flex-col items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
      {body}
      {home}
    </section>
  )
}
