import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import StatusMessage from '../../components/StatusMessage.tsx'
import { cardRepo, deckRepo, settingsRepo } from '../../db/index.ts'
import { useT } from '../../i18n/index.ts'
import { BUILT_IN_DECKS } from '../../lib/decks/builtInDecks.ts'
import { getDeckCounts, sumDeckCounts } from '../../lib/decks/deckCounts.ts'
import { getDeckWordIds } from '../../lib/decks/deckWordIds.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import type { Deck, DeckCounts } from '../../types/deck.ts'
import DeckCard from './DeckCard.tsx'
import { useNow } from './useNow.ts'

interface DeckRow {
  deck: Deck
  counts: DeckCounts
}

export default function HomePage() {
  const vocab = useVocab()
  const t = useT()
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  const cards = useLiveQuery(() => cardRepo.getAllCards(), [])
  const customDecks = useLiveQuery(() => deckRepo.getAllDecks(), [])
  const now = useNow()

  const rows = useMemo<{ builtIn: DeckRow[]; custom: DeckRow[] } | undefined>(() => {
    if (vocab.status !== 'ready' || !settings || !cards || !customDecks) return undefined
    // Counts are in cards: a word has one card per enabled direction.
    const toRow = (deck: Deck): DeckRow => {
      const wordIds = getDeckWordIds(deck, vocab.data)
      return {
        deck,
        counts: sumDeckCounts(
          settings.directions.map((direction) => getDeckCounts(wordIds, cards, direction, now)),
        ),
      }
    }
    return { builtIn: BUILT_IN_DECKS.map(toRow), custom: customDecks.map(toRow) }
  }, [vocab, settings, cards, customDecks, now])

  if (vocab.status === 'error') {
    return (
      <StatusMessage role="alert" title={t('home.loadErrorTitle')}>
        <p>{vocab.error.message}</p>
        <button
          type="button"
          onClick={vocab.retry}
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
      <section aria-labelledby="builtin-heading">
        <h2 id="builtin-heading" className="mb-3 text-xl font-semibold">
          {t('home.decks')}
        </h2>
        <ul className="space-y-3">
          {rows.builtIn.map(({ deck, counts }) => (
            <DeckCard key={deck.id} deck={deck} counts={counts} />
          ))}
        </ul>
      </section>
      {rows.custom.length > 0 && (
        <section aria-labelledby="custom-heading">
          <h2 id="custom-heading" className="mb-3 text-xl font-semibold">
            {t('home.customDecks')}
          </h2>
          <ul className="space-y-3">
            {rows.custom.map(({ deck, counts }) => (
              <DeckCard key={deck.id} deck={deck} counts={counts} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
