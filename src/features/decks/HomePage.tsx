import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import StatusMessage from '../../components/StatusMessage.tsx'
import { cardRepo, deckRepo, reviewLogRepo, settingsRepo, wordEditRepo } from '../../db/index.ts'
import { useT } from '../../i18n/index.ts'
import { BUILT_IN_DECKS } from '../../lib/decks/builtInDecks.ts'
import { getDeckWordIds } from '../../lib/decks/deckWordIds.ts'
import { buildQueue, type QueueCounts } from '../../lib/queue/buildQueue.ts'
import { getStudyDayStart } from '../../lib/time/studyDay.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import type { Deck } from '../../types/deck.ts'
import { getTodaySummary } from '../../lib/queue/todaySummary.ts'
import DeckCard from './DeckCard.tsx'
import TodaySummary from './TodaySummary.tsx'
import { useNow } from './useNow.ts'

type TodaySummaryData = ReturnType<typeof getTodaySummary>

interface DeckRow {
  deck: Deck
  total: number
  today: QueueCounts
}

export default function HomePage() {
  const t = useT()
  const vocab = useVocab()
  const translations = useTranslations()
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  const cards = useLiveQuery(() => cardRepo.getAllCards(), [])
  const customDecks = useLiveQuery(() => deckRepo.getAllDecks(), [])
  const edits = useLiveQuery(() => wordEditRepo.getAll(), [])
  const now = useNow()
  const dayStart = getStudyDayStart(now)
  const todayLogs = useLiveQuery(
    () => reviewLogRepo.getByDateRange(dayStart, Number.MAX_SAFE_INTEGER),
    [dayStart],
  )

  const rows = useMemo<
    { builtIn: DeckRow[]; custom: DeckRow[]; today: TodaySummaryData } | undefined
  >(() => {
    if (
      vocab.status !== 'ready' ||
      translations.status !== 'ready' ||
      !settings ||
      !cards ||
      !customDecks ||
      !edits ||
      !todayLogs
    ) {
      return undefined
    }
    const editsById = new Map(edits.map((edit) => [edit.wordId, edit]))
    // What you will actually study today: limited, and without untranslated words.
    const toRow = (deck: Deck): DeckRow => {
      const deckWordIds = getDeckWordIds(deck, vocab.data)
      const { counts } = buildQueue({
        deckWordIds,
        vocab: vocab.data,
        cards,
        translations: translations.data,
        edits: editsById,
        settings,
        todayLogs,
        now,
      })
      return { deck, total: deckWordIds.length, today: counts }
    }
    return {
      builtIn: BUILT_IN_DECKS.map(toRow),
      custom: customDecks.map(toRow),
      today: getTodaySummary({ cards, settings, todayLogs, now }),
    }
  }, [vocab, translations, settings, cards, customDecks, edits, todayLogs, now])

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
  if (!rows) return <StatusMessage title={t('common.loading')} />

  return (
    <div className="space-y-8">
      <TodaySummary summary={rows.today} />
      <section aria-labelledby="builtin-heading">
        <h2 id="builtin-heading" className="mb-3 text-xl font-semibold">
          {t('home.decks')}
        </h2>
        <ul className="space-y-3">
          {rows.builtIn.map(({ deck, total, today }) => (
            <DeckCard key={deck.id} deck={deck} total={total} today={today} />
          ))}
        </ul>
      </section>
      {rows.custom.length > 0 && (
        <section aria-labelledby="custom-heading">
          <h2 id="custom-heading" className="mb-3 text-xl font-semibold">
            {t('home.customDecks')}
          </h2>
          <ul className="space-y-3">
            {rows.custom.map(({ deck, total, today }) => (
              <DeckCard key={deck.id} deck={deck} total={total} today={today} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
