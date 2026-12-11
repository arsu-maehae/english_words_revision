import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { formatDuration } from '../../lib/time/formatDuration.ts'
import type { SessionPhase } from './useReviewSession.ts'

interface SessionEndProps {
  phase: Exclude<SessionPhase, 'card'>
  studied: number
  timeMs: number
  /** Minutes until the learning card is due (at least 1). Only for `wait`. */
  waitMinutes: number
  /** A card is due now: the Continue button is enabled. */
  waitReady: boolean
  awaitingTranslation: number
  /** Every word of the deck is still awaiting translation. */
  allUntranslated: boolean
  onContinue: () => void
  onStudyNow: () => void
}

const primaryButton =
  'rounded-xl bg-indigo-600 px-6 py-3 text-base font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-indigo-600'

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
  studied,
  timeMs,
  waitMinutes,
  waitReady,
  awaitingTranslation,
  allUntranslated,
  onContinue,
  onStudyNow,
}: SessionEndProps) {
  const t = useT()
  const language = useUiLanguage()

  const summary = studied > 0 && (
    <dl className="flex justify-center gap-10">
      <Figure label={t('review.done.cards')} value={formatNumber(studied, language)} />
      <Figure label={t('review.done.time')} value={formatDuration(timeMs, language)} />
    </dl>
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
    body = (
      <>
        <h2 className="text-2xl font-semibold">
          {waitReady
            ? t('review.wait.ready')
            : waitMinutes === 1
              ? t('review.wait.titleOne')
              : t('review.wait.title', { minutes: waitMinutes })}
        </h2>
        <p className="text-slate-600 dark:text-slate-400">{t('review.wait.body')}</p>
        {summary}
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className={primaryButton}
            disabled={!waitReady}
            onClick={onContinue}
          >
            {t('review.wait.continue')}
          </button>
          {!waitReady && (
            <button
              type="button"
              onClick={onStudyNow}
              className="rounded-xl border border-slate-300 px-6 py-3 text-base font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t('review.wait.studyNow')}
            </button>
          )}
        </div>
        {awaiting}
      </>
    )
  } else if (phase === 'done') {
    body = (
      <>
        <h2 className="text-2xl font-semibold">{t('review.done.title')}</h2>
        {summary}
        <p className="text-slate-600 dark:text-slate-400">{t('review.done.finished')}</p>
        {awaiting}
      </>
    )
  } else {
    body = (
      <>
        <h2 className="text-2xl font-semibold">
          {allUntranslated ? t('review.empty.untranslatedTitle') : t('review.empty.title')}
        </h2>
        <p className="max-w-md text-slate-600 dark:text-slate-400">
          {allUntranslated ? t('review.empty.untranslatedBody') : t('review.empty.body')}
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
