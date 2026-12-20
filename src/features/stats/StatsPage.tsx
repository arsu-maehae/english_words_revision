import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import StatusMessage from '../../components/StatusMessage.tsx'
import { cardRepo, deckRepo, ignoredRepo, settingsRepo, wordEditRepo } from '../../db/index.ts'
import { getReviewHistory } from '../../db/statsRepo.ts'
import { useT } from '../../i18n/index.ts'
import { builtInDecksFor } from '../../lib/decks/builtInDecks.ts'
import { studyDayBegins } from '../../lib/stats/days.ts'
import { calendarStart } from '../../lib/stats/activity.ts'
import { buildStats } from '../../lib/stats/overview.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { useNow } from '../decks/useNow.ts'
import CurrentSections from './CurrentSections.tsx'
import HistorySections from './HistorySections.tsx'

export default function StatsPage() {
  const t = useT()
  const vocab = useVocab()
  const translations = useTranslations()
  const now = useNow()
  const from = studyDayBegins(calendarStart(now))
  const history = useLiveQuery(() => getReviewHistory(from), [from])
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  const cards = useLiveQuery(() => cardRepo.getAllCards(), [])
  const customDecks = useLiveQuery(() => deckRepo.getAllDecks(), [])
  const edits = useLiveQuery(() => wordEditRepo.getAll(), [])
  const ignoredRows = useLiveQuery(() => ignoredRepo.getAll(), [])

  const stats = useMemo(() => {
    if (
      vocab.status !== 'ready' ||
      translations.status !== 'ready' ||
      !history ||
      !settings ||
      !cards ||
      !customDecks ||
      !edits ||
      !ignoredRows
    ) {
      return undefined
    }
    return buildStats({
      history,
      cards,
      vocab: vocab.data,
      sources: {
        translations: translations.data,
        edits: new Map(edits.map((edit) => [edit.wordId, edit])),
      },
      ignored: new Set(ignoredRows.map((row) => row.wordId)),
      directions: settings.directions,
      decks: [...customDecks, ...builtInDecksFor(vocab.data)],
      now,
    })
  }, [vocab, translations, history, settings, cards, customDecks, edits, ignoredRows, now])

  const heading = <h1 className="text-2xl font-semibold">{t('stats.title')}</h1>
  const failure =
    vocab.status === 'error'
      ? { titleKey: 'home.loadErrorTitle' as const, error: vocab.error, retry: vocab.retry }
      : translations.status === 'error'
        ? {
            titleKey: 'home.loadTranslationsErrorTitle' as const,
            error: translations.error,
            retry: translations.retry,
          }
        : undefined
  if (failure) {
    return (
      <StatusMessage role="alert" title={t(failure.titleKey)}>
        <p>{failure.error.message}</p>
        <button
          type="button"
          onClick={failure.retry}
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          {t('common.retry')}
        </button>
      </StatusMessage>
    )
  }
  if (!stats || !history) return <StatusMessage title={t('common.loading')} />

  // Nothing reviewed yet: say so, rather than show a page of zeros.
  if (history.times.length === 0) {
    return (
      <div className="space-y-4">
        {heading}
        <div className="rounded-xl border border-slate-200 p-8 text-center dark:border-slate-800">
          <h2 className="text-lg font-semibold">{t('stats.empty.title')}</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-400">{t('stats.empty.body')}</p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {t('stats.empty.link')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {heading}
      <HistorySections stats={stats} />
      <CurrentSections stats={stats} directions={settings?.directions.length ?? 1} />
    </div>
  )
}
