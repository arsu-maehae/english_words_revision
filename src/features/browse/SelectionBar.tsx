import { useEffect, useRef } from 'react'
import { CloseIcon, EyeIcon, MinusIcon } from '../../components/icons.tsx'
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
  'inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-sm font-medium hover:bg-slate-100 md:px-3 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
/** An icon on phones, words from the md breakpoint up. */
const compact = 'max-md:size-10 max-md:px-0'

/**
 * "Select all on this page / all N matches", and what to do with the selection.
 * The actions sit in one line fixed above the tab bar on phones, and in a bar
 * that sticks to the top on wider screens.
 */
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
  const count = formatNumber(selectedCount, language)
  /** Phones have room for only one of Ignore / Stop ignoring as words. */
  const restoreIsSecond = onIgnore !== undefined

  return (
    <div
      className={[
        'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-1',
        selectedCount > 0
          ? 'md:sticky md:top-14 md:z-[5] md:border md:border-indigo-300 md:bg-indigo-50 md:py-2 md:dark:border-indigo-800 md:dark:bg-indigo-950'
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
        <div
          role="group"
          aria-label={t('select.actions')}
          className="flex items-center gap-1 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:border-t max-md:border-indigo-300 max-md:bg-indigo-50 max-md:px-2 max-md:py-2 md:w-full md:flex-wrap md:gap-2 max-md:dark:border-indigo-800 max-md:dark:bg-indigo-950"
        >
          <span aria-live="polite" className="mr-auto min-w-0 px-1 text-sm font-semibold">
            <span aria-hidden="true" className="md:hidden">
              {count}
            </span>
            <span className="max-md:sr-only">{t('select.count', { count })}</span>
          </span>
          <button
            type="button"
            className={button}
            onClick={onAddToDeck}
            aria-label={t('deck.addTo')}
          >
            <span aria-hidden="true" className="md:hidden">
              {t('select.shortAdd')}
            </span>
            <span aria-hidden="true" className="max-md:hidden">
              {t('deck.addTo')}
            </span>
          </button>
          {onRemoveFromDeck && (
            <button
              type="button"
              className={`${button} ${compact}`}
              onClick={onRemoveFromDeck}
              aria-label={t('deck.removeFrom')}
              title={t('deck.removeFrom')}
            >
              <span className="md:hidden">
                <MinusIcon />
              </span>
              <span className="max-md:hidden">{t('deck.removeFrom')}</span>
            </button>
          )}
          {onIgnore && (
            <button type="button" className={button} onClick={onIgnore}>
              {t('ignore.action')}
            </button>
          )}
          {onUnignore && (
            <button
              type="button"
              className={restoreIsSecond ? `${button} ${compact}` : button}
              onClick={onUnignore}
              aria-label={t('ignore.undo')}
              title={t('ignore.undo')}
            >
              {restoreIsSecond && (
                <span className="md:hidden">
                  <EyeIcon size={20} />
                </span>
              )}
              <span className={restoreIsSecond ? 'max-md:hidden' : ''}>{t('ignore.undo')}</span>
            </button>
          )}
          <button
            type="button"
            className={`${button} ${compact}`}
            onClick={onClear}
            aria-label={t('select.clear')}
            title={t('select.clear')}
          >
            <span className="md:hidden">
              <CloseIcon />
            </span>
            <span className="max-md:hidden">{t('select.clear')}</span>
          </button>
        </div>
      )}
    </div>
  )
}
