import { useEffect, useRef } from 'react'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'

interface SelectionBarProps {
  selectedCount: number
  matchCount: number
  /** How many of the current page's rows are selected, and how many there are. */
  pageSelected: number
  pageSize: number
  onTogglePage: (select: boolean) => void
  onSelectAll: () => void
  onClear: () => void
  onAddToDeck: () => void
  /** Each is set when some selected word can be ignored / restored. */
  onIgnore: (() => void) | undefined
  onUnignore: (() => void) | undefined
  /** Set when the results are filtered to a custom deck. */
  onRemoveFromDeck: (() => void) | undefined
}

const button =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'

/** "Select all on this page / all N matches", and what to do with the selection. */
export default function SelectionBar({
  selectedCount,
  matchCount,
  pageSelected,
  pageSize,
  onTogglePage,
  onSelectAll,
  onClear,
  onAddToDeck,
  onIgnore,
  onUnignore,
  onRemoveFromDeck,
}: SelectionBarProps) {
  const t = useT()
  const language = useUiLanguage()
  const pageBox = useRef<HTMLInputElement>(null)
  const partial = pageSelected > 0 && pageSelected < pageSize
  useEffect(() => {
    if (pageBox.current) pageBox.current.indeterminate = partial
  }, [partial])

  return (
    <div
      className={[
        'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-1',
        selectedCount > 0
          ? 'sticky top-14 z-[5] border border-indigo-300 bg-indigo-50 py-2 dark:border-indigo-800 dark:bg-indigo-950'
          : '',
      ].join(' ')}
    >
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          ref={pageBox}
          type="checkbox"
          checked={pageSize > 0 && pageSelected === pageSize}
          onChange={(event) => {
            onTogglePage(event.target.checked)
          }}
          className="size-5 accent-indigo-600"
        />
        {t('select.page')}
      </label>
      {selectedCount < matchCount && (
        <button
          type="button"
          onClick={onSelectAll}
          className="min-h-11 text-sm font-medium text-indigo-700 underline dark:text-indigo-300"
        >
          {t('select.all', { count: formatNumber(matchCount, language) })}
        </button>
      )}
      {selectedCount > 0 && (
        <div className="flex w-full flex-wrap items-center gap-2">
          <span aria-live="polite" className="mr-auto text-sm font-semibold">
            {t('select.count', { count: formatNumber(selectedCount, language) })}
          </span>
          <button type="button" className={button} onClick={onAddToDeck}>
            {t('deck.addTo')}
          </button>
          {onRemoveFromDeck && (
            <button type="button" className={button} onClick={onRemoveFromDeck}>
              {t('deck.removeFrom')}
            </button>
          )}
          {onIgnore && (
            <button type="button" className={button} onClick={onIgnore}>
              {t('ignore.action')}
            </button>
          )}
          {onUnignore && (
            <button type="button" className={button} onClick={onUnignore}>
              {t('ignore.undo')}
            </button>
          )}
          <button type="button" className={button} onClick={onClear}>
            {t('select.clear')}
          </button>
        </div>
      )}
    </div>
  )
}
