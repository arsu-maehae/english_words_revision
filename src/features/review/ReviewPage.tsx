import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import StatusMessage from '../../components/StatusMessage.tsx'
import { useT } from '../../i18n/index.ts'
import { builtInDecksFor, findDeck } from '../../lib/decks/builtInDecks.ts'
import { getDeckWordIds } from '../../lib/decks/deckWordIds.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { loadReviewState, type ReviewState } from './loadReviewState.ts'
import ReviewSession from './ReviewSession.tsx'
import type { ReviewData } from './useReviewSession.ts'

type StateLoad =
  | { status: 'loading' }
  | { status: 'error'; error: Error }
  | { status: 'ready'; state: ReviewState }

/**
 * /review/:deckId. Loads the vocabulary, the translations and the user's data
 * once, then hands them to the session, which keeps its own copy in step with
 * what it saves (so there is no re-loading, and no flicker, between answers).
 */
export default function ReviewPage() {
  const t = useT()
  const { deckId = '' } = useParams()
  const vocab = useVocab()
  const translations = useTranslations()
  const [load, setLoad] = useState<StateLoad>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadReviewState(Date.now()).then(
      (state) => {
        if (!cancelled) setLoad({ status: 'ready', state })
      },
      (error: unknown) => {
        if (!cancelled) {
          setLoad({
            status: 'error',
            error: error instanceof Error ? error : new Error(String(error)),
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  // The hooks return a fresh object every render, so depend on the loaded data itself.
  const vocabData = vocab.status === 'ready' ? vocab.data : undefined
  const deck = useMemo(
    () =>
      load.status === 'ready' && vocabData !== undefined
        ? findDeck(deckId, load.state.customDecks, builtInDecksFor(vocabData))
        : undefined,
    [load, deckId, vocabData],
  )
  const translationsData = translations.status === 'ready' ? translations.data : undefined
  const state = load.status === 'ready' ? load.state : undefined
  const data = useMemo<ReviewData | undefined>(() => {
    if (
      vocabData === undefined ||
      translationsData === undefined ||
      state === undefined ||
      deck === undefined
    ) {
      return undefined
    }
    return {
      deck,
      deckWordIds: getDeckWordIds(deck, vocabData),
      vocab: vocabData,
      translations: translationsData,
      edits: state.edits,
      ignored: state.ignored,
      settings: state.settings,
      cards: state.cards,
      todayLogs: state.todayLogs,
    }
  }, [vocabData, translationsData, state, deck])

  const failure =
    vocab.status === 'error'
      ? { title: t('home.loadErrorTitle'), error: vocab.error, retry: vocab.retry }
      : translations.status === 'error'
        ? {
            title: t('home.loadTranslationsErrorTitle'),
            error: translations.error,
            retry: translations.retry,
          }
        : load.status === 'error'
          ? {
              title: t('home.loadErrorTitle'),
              error: load.error,
              retry: () => {
                setLoad({ status: 'loading' })
                setAttempt((n) => n + 1)
              },
            }
          : undefined
  if (failure) {
    return (
      <StatusMessage role="alert" title={failure.title}>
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
  if (vocab.status !== 'ready' || translations.status !== 'ready' || load.status !== 'ready') {
    return <StatusMessage title={t('common.loading')} />
  }
  if (data === undefined) {
    return (
      <StatusMessage title={t('review.deckNotFound')}>
        <Link to="/" className="text-indigo-600 underline dark:text-indigo-400">
          {t('review.backHome')}
        </Link>
      </StatusMessage>
    )
  }

  return <ReviewSession key={data.deck.id} data={data} />
}
