import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import StatusMessage from '../../components/StatusMessage.tsx'
import { reportWriteError } from '../../components/writeError.ts'
import { deckRepo, ignoredRepo, wordEditRepo } from '../../db/index.ts'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { matchesFilters, type BrowseFilters } from '../../lib/browse/filters.ts'
import { PAGE_SIZE, paginate } from '../../lib/browse/paginate.ts'
import { buildSearchIndex, searchWords } from '../../lib/browse/search.ts'
import { builtInDecksFor, findDeck, isBuiltInDeck } from '../../lib/decks/builtInDecks.ts'
import { getDeckWordIds } from '../../lib/decks/deckWordIds.ts'
import { downloadJson } from '../../lib/download.ts'
import { buildDisplayMap } from '../../lib/translations/displayEntry.ts'
import { buildEditsExport } from '../../lib/translations/wordEdit.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import type { LoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { listChoices, listName } from '../../lib/vocab/listName.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { LISTS } from '../../types/vocab.ts'
import type { LoadedVocab } from '../../lib/vocab/validateVocab.ts'
import type { CustomDeck } from '../../types/deck.ts'
import type { WordEdit } from '../../types/translation.ts'
import AddToDeckDialog from './AddToDeckDialog.tsx'
import FilterPanel from './FilterPanel.tsx'
import Pagination from './Pagination.tsx'
import ResultRow from './ResultRow.tsx'
import SearchBox from './SearchBox.tsx'
import SelectionBar from './SelectionBar.tsx'
import { useBrowseQuery } from './useBrowseQuery.ts'
import WordPanel from './WordPanel.tsx'

interface BrowserProps {
  vocab: LoadedVocab
  translations: LoadedTranslations
  edits: readonly WordEdit[]
  customDecks: readonly CustomDeck[]
  ignored: ReadonlySet<string>
}

function Browser({ vocab, translations, edits, customDecks, ignored }: BrowserProps) {
  const t = useT()
  const language = useUiLanguage()
  const lists = useMemo(() => listChoices(vocab, LISTS), [vocab])
  const listIds = useMemo(() => lists.map((list) => list.value), [lists])
  const { query, update, openWord, showWord, closeWord } = useBrowseQuery(listIds)
  const top = useRef<HTMLDivElement>(null)

  const index = useMemo(() => buildSearchIndex(vocab.entries), [vocab])
  const editsById = useMemo(() => new Map(edits.map((edit) => [edit.wordId, edit])), [edits])
  const display = useMemo(
    () => buildDisplayMap(vocab.entries, { translations, edits: editsById }),
    [vocab, translations, editsById],
  )
  const builtIn = useMemo(() => builtInDecksFor(vocab), [vocab])
  const decks = useMemo(() => [...builtIn, ...customDecks], [builtIn, customDecks])

  const results = useMemo(() => {
    const { filters } = query
    const deck =
      filters.deck === undefined ? undefined : findDeck(filters.deck, customDecks, builtIn)
    const context = {
      display,
      edited: new Set(editsById.keys()),
      ignored,
      deckWords: deck === undefined ? undefined : new Set(getDeckWordIds(deck, vocab)),
    }
    return searchWords(index, query.q, (id) => display.get(id)?.thai).filter((entry) =>
      matchesFilters(entry, filters, context),
    )
  }, [index, query, display, editsById, ignored, customDecks, vocab, builtIn])

  const page = paginate(results, query.page)

  const exportable = Object.keys(buildEditsExport(edits, vocab, new Date()).edits).length
  const exportEdits = () => {
    downloadJson('edits.json', buildEditsExport(edits, vocab, new Date()))
  }

  const search = useCallback(
    (q: string) => {
      // Typing on refines one history entry; starting a search adds one, so Back undoes it.
      update({ ...query, q, page: 1 }, { replace: query.q !== '' })
    },
    [query, update],
  )
  const filter = (filters: BrowseFilters) => {
    update({ ...query, filters, page: 1 })
  }
  const goToPage = (next: number) => {
    update({ ...query, page: next })
    top.current?.scrollIntoView({ block: 'start' })
  }

  // --- Selection: kept across pages, dropped when the results change ---------
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set())
  const [notice, setNotice] = useState('')
  const [adding, setAdding] = useState(false)
  const resultKey = JSON.stringify([query.q, query.filters])
  const [selectionFor, setSelectionFor] = useState(resultKey)
  if (selectionFor !== resultKey) {
    setSelectionFor(resultKey)
    setSelection(new Set())
    setNotice('')
  }

  const select = (ids: readonly string[], on: boolean) => {
    setNotice('')
    setSelection((current) => {
      const next = new Set(current)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }
  const pageIds = page.items.map((word) => word.id)

  const filteredDeck =
    query.filters.deck === undefined
      ? undefined
      : findDeck(query.filters.deck, customDecks, builtInDecksFor(vocab))
  const removeFromDeck =
    filteredDeck === undefined || isBuiltInDeck(filteredDeck)
      ? undefined
      : () => {
          deckRepo
            .removeWords(filteredDeck.id, [...selection])
            .then((count) => {
              setSelection(new Set())
              setNotice(
                t('deck.removed', {
                  count: formatNumber(count, language),
                  deck: filteredDeck.name,
                }),
              )
            })
            .catch(reportWriteError)
        }

  const setIgnored = (ids: readonly string[], ignore: boolean, then?: () => void) => {
    const save = ignore ? ignoredRepo.ignore(ids) : ignoredRepo.unignore(ids)
    save
      .then((count) => {
        setNotice(
          t(ignore ? 'ignore.done' : 'ignore.restored', { count: formatNumber(count, language) }),
        )
        then?.()
      })
      .catch(reportWriteError)
  }
  const selectedIds = [...selection]
  /** Bulk ignore / restore, offered when it would change something. */
  const bulkIgnore = (ignore: boolean) =>
    selectedIds.some((id) => ignored.has(id) !== ignore)
      ? () => {
          setIgnored(selectedIds, ignore, () => {
            setSelection(new Set())
          })
        }
      : undefined
  const toggleIgnore = (id: string, ignore: boolean) => {
    setIgnored([id], ignore)
  }

  const open = query.word === undefined ? undefined : vocab.byId.get(query.word)

  // --- Stepping through the list from the panel ------------------------------
  // The list is taken as it was when the panel opened: saving an edit can move a
  // word out of the filtered results, and the positions must not shift under you.
  const [order, setOrder] = useState<{ key: string; ids: readonly string[] }>()
  if (open !== undefined && order?.key !== resultKey) {
    setOrder({ key: resultKey, ids: results.map((word) => word.id) })
  } else if (open === undefined && order !== undefined) {
    setOrder(undefined)
  }
  const position = open === undefined || order === undefined ? -1 : order.ids.indexOf(open.id)
  const pageOf = (at: number) => Math.floor(at / PAGE_SIZE) + 1
  const step = (delta: -1 | 1) => {
    const next = order?.ids[position + delta]
    if (position >= 0 && next !== undefined) showWord(next, pageOf(position + delta))
  }

  // Once the panel closes, show the page and row of the last word looked at.
  const lastSeen = useRef<{ key: string; id: string; page: number }>(undefined)
  useEffect(() => {
    if (open !== undefined) {
      if (position >= 0) lastSeen.current = { key: resultKey, id: open.id, page: pageOf(position) }
      return
    }
    const seen = lastSeen.current
    if (seen?.key !== resultKey) return
    if (query.page !== seen.page) {
      update({ ...query, page: seen.page }, { replace: true })
      return
    }
    lastSeen.current = undefined
    const rows = document.querySelectorAll<HTMLElement>('[data-row]')
    ;[...rows].find((row) => row.dataset.row === seen.id)?.focus()
  })

  return (
    <div ref={top} className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('browse.title')}</h1>
        <button
          type="button"
          disabled={exportable === 0}
          onClick={exportEdits}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t('browse.export', { count: formatNumber(exportable, language) })}
        </button>
      </div>
      <SearchBox value={query.q} onSearch={search} />
      <FilterPanel filters={query.filters} decks={decks} lists={lists} onChange={filter} />
      <p role="status" className="text-sm text-slate-600 dark:text-slate-400">
        {t(results.length === 1 ? 'browse.matchesOne' : 'browse.matches', {
          count: formatNumber(results.length, language),
        })}
      </p>
      <p aria-live="polite" className="text-sm font-medium text-green-700 dark:text-green-400">
        {notice}
      </p>
      {results.length > 0 && (
        <SelectionBar
          selectedCount={selection.size}
          matchCount={results.length}
          pageSelected={pageIds.filter((id) => selection.has(id)).length}
          pageSize={pageIds.length}
          onTogglePage={(on) => {
            select(pageIds, on)
          }}
          onSelectAll={() => {
            select(
              results.map((word) => word.id),
              true,
            )
          }}
          onClear={() => {
            setSelection(new Set())
          }}
          onAddToDeck={() => {
            setAdding(true)
          }}
          onRemoveFromDeck={removeFromDeck}
          onIgnore={bulkIgnore(true)}
          onUnignore={bulkIgnore(false)}
        />
      )}
      {results.length === 0 ? (
        <p className="py-8 text-center text-slate-600 dark:text-slate-400">
          {t('browse.noMatches')}
        </p>
      ) : (
        <ul
          aria-label={t('browse.results')}
          className="space-y-2 md:space-y-0 md:overflow-hidden md:rounded-xl md:border md:border-slate-200 md:dark:border-slate-800"
        >
          {page.items.map((word) => (
            <ResultRow
              key={word.id}
              word={word}
              entry={display.get(word.id)}
              edited={editsById.has(word.id)}
              selected={selection.has(word.id)}
              ignored={ignored.has(word.id)}
              onToggleIgnore={toggleIgnore}
              onSelect={(id, on) => {
                select([id], on)
              }}
              onOpen={openWord}
            />
          ))}
        </ul>
      )}
      <Pagination page={page.page} pageCount={page.pageCount} onPage={goToPage} />
      {/* Room for the selection bar that phones have fixed at the bottom. */}
      {selection.size > 0 && <div aria-hidden="true" className="h-20 md:hidden" />}
      {adding && (
        <AddToDeckDialog
          wordIds={[...selection]}
          customDecks={customDecks}
          decks={decks}
          onAdded={(deck, added) => {
            setAdding(false)
            setSelection(new Set())
            setNotice(t('deck.added', { count: formatNumber(added, language), deck }))
          }}
          onClose={() => {
            setAdding(false)
          }}
        />
      )}
      {open && (
        <WordPanel
          word={open}
          position={position < 0 ? undefined : { index: position, total: order?.ids.length ?? 0 }}
          onStep={step}
          listLabel={listName(open.list, vocab.packs)}
          entry={display.get(open.id)}
          shipped={translations.getTranslation(open.id)}
          edit={editsById.get(open.id)}
          ignored={ignored.has(open.id)}
          onToggleIgnore={toggleIgnore}
          onClose={closeWord}
        />
      )}
    </div>
  )
}

export default function BrowsePage() {
  const t = useT()
  const vocab = useVocab()
  const translations = useTranslations()
  const edits = useLiveQuery(() => wordEditRepo.getAll(), [])
  const customDecks = useLiveQuery(() => deckRepo.getAllDecks(), [])
  const ignoredRows = useLiveQuery(() => ignoredRepo.getAll(), [])
  const ignored = useMemo(
    () => (ignoredRows ? new Set(ignoredRows.map((row) => row.wordId)) : undefined),
    [ignoredRows],
  )

  const failure =
    vocab.status === 'error'
      ? { title: t('home.loadErrorTitle'), error: vocab.error, retry: vocab.retry }
      : translations.status === 'error'
        ? {
            title: t('home.loadTranslationsErrorTitle'),
            error: translations.error,
            retry: translations.retry,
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
  if (
    vocab.status !== 'ready' ||
    translations.status !== 'ready' ||
    !edits ||
    !customDecks ||
    !ignored
  ) {
    return <StatusMessage title={t('common.loading')} />
  }
  return (
    <Browser
      vocab={vocab.data}
      translations={translations.data}
      edits={edits}
      customDecks={customDecks}
      ignored={ignored}
    />
  )
}
