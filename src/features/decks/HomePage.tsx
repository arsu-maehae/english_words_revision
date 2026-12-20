import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useRef, useState } from 'react'
import StatusMessage from '../../components/StatusMessage.tsx'
import { reportWriteError } from '../../components/writeError.ts'
import {
  cardRepo,
  deckRepo,
  ignoredRepo,
  reviewLogRepo,
  settingsRepo,
  wordEditRepo,
} from '../../db/index.ts'
import { useT } from '../../i18n/index.ts'
import { builtInDecksFor } from '../../lib/decks/builtInDecks.ts'
import { getDeckWordIds } from '../../lib/decks/deckWordIds.ts'
import { buildQueue, type QueueCounts } from '../../lib/queue/buildQueue.ts'
import { getStudyDayStart } from '../../lib/time/studyDay.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import type { CustomDeck, Deck } from '../../types/deck.ts'
import { getTodaySummary } from '../../lib/queue/todaySummary.ts'
import BackupReminder from './BackupReminder.tsx'
import DeckCard from './DeckCard.tsx'
import DeckFormDialog from './DeckFormDialog.tsx'
import TodaySummary from './TodaySummary.tsx'
import WelcomeCard from './WelcomeCard.tsx'
import { useNow } from './useNow.ts'

type TodaySummaryData = ReturnType<typeof getTodaySummary>

interface DeckRow<D extends Deck = Deck> {
  deck: D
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
  const ignoredRows = useLiveQuery(() => ignoredRepo.getAll(), [])
  const reviewCount = useLiveQuery(() => reviewLogRepo.count(), [])
  const now = useNow()
  const page = useRef<HTMLDivElement>(null)
  /** The open deck dialog: a new deck, or the one being renamed. */
  const [dialog, setDialog] = useState<'new' | CustomDeck>()
  const dayStart = getStudyDayStart(now)
  const todayLogs = useLiveQuery(
    () => reviewLogRepo.getByDateRange(dayStart, Number.MAX_SAFE_INTEGER),
    [dayStart],
  )

  const rows = useMemo<
    { builtIn: DeckRow[]; custom: DeckRow<CustomDeck>[]; today: TodaySummaryData } | undefined
  >(() => {
    if (
      vocab.status !== 'ready' ||
      translations.status !== 'ready' ||
      !settings ||
      !cards ||
      !customDecks ||
      !edits ||
      !ignoredRows ||
      !todayLogs
    ) {
      return undefined
    }
    const editsById = new Map(edits.map((edit) => [edit.wordId, edit]))
    const ignored = new Set(ignoredRows.map((row) => row.wordId))
    // What you will actually study today: limited, and without untranslated words.
    const toRow = <D extends Deck>(deck: D): DeckRow<D> => {
      const deckWordIds = getDeckWordIds(deck, vocab.data)
      const { counts } = buildQueue({
        deckWordIds,
        vocab: vocab.data,
        cards,
        translations: translations.data,
        edits: editsById,
        ignored,
        settings,
        todayLogs,
        now,
      })
      return { deck, total: deckWordIds.length - counts.ignored, today: counts }
    }
    return {
      builtIn: builtInDecksFor(vocab.data).map(toRow),
      custom: customDecks.map(toRow),
      today: getTodaySummary({
        cards,
        settings,
        todayLogs,
        ignored,
        isLoaded: (wordId) => vocab.data.byId.has(wordId),
        now,
      }),
    }
  }, [vocab, translations, settings, cards, customDecks, edits, ignoredRows, todayLogs, now])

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
  // Wait for everything above the decks too: nothing may appear later and push them down.
  if (!rows || !settings || reviewCount === undefined) {
    return <StatusMessage title={t('common.loading')} />
  }

  const allDecks: Deck[] = [...rows.builtIn.map((row) => row.deck), ...(customDecks ?? [])]
  // Where focus goes when the welcome card is dismissed. No scrolling: the card
  // is about to disappear, which brings the deck up.
  const focusFirstDeck = () => {
    page.current?.querySelector<HTMLElement>('[data-study]')?.focus({ preventScroll: true })
  }
  const remove = (deck: CustomDeck) => {
    if (window.confirm(t('deck.deleteConfirm', { deck: deck.name }))) {
      deckRepo.deleteDeck(deck.id).catch(reportWriteError)
    }
  }

  const builtInSection = (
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
  )
  const customSection = (
    <section aria-labelledby="custom-heading">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="custom-heading" className="text-xl font-semibold">
          {t('home.customDecks')}
        </h2>
        <button
          type="button"
          onClick={() => {
            setDialog('new')
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t('deck.new')}
        </button>
      </div>
      {rows.custom.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('deck.none')}</p>
      ) : (
        <ul className="space-y-3">
          {rows.custom.map(({ deck, total, today }) => (
            <DeckCard
              key={deck.id}
              deck={deck}
              total={total}
              today={today}
              onRename={() => {
                setDialog(deck)
              }}
              onDelete={() => {
                remove(deck)
              }}
            />
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div ref={page} className="space-y-8">
      <h1 className="sr-only">{t('nav.home')}</h1>
      <WelcomeCard reviews={reviewCount} settings={settings} onDismiss={focusFirstDeck} />
      <BackupReminder reviews={reviewCount} settings={settings} />
      <TodaySummary summary={rows.today} />
      {/* Your own decks come first once you have one. */}
      {rows.custom.length > 0 ? customSection : builtInSection}
      {rows.custom.length > 0 ? builtInSection : customSection}
      {dialog !== undefined && (
        <DeckFormDialog
          title={t(dialog === 'new' ? 'deck.new' : 'deck.renameTitle')}
          submitLabel={t(dialog === 'new' ? 'deck.create' : 'edit.save')}
          decks={allDecks}
          {...(dialog === 'new' ? {} : { editing: dialog })}
          onSubmit={async (fields) => {
            if (dialog === 'new') await deckRepo.createDeck(fields)
            else await deckRepo.updateDeck(dialog.id, fields)
          }}
          onClose={() => {
            setDialog(undefined)
          }}
        />
      )}
    </div>
  )
}
