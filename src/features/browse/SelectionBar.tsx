import { useEffect, useRef } from 'react'
import { CloseIcon, EyeIcon, EyeOffIcon, MinusIcon, PlusIcon } from '../../components/icons.tsx'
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

/** An icon above its label on phones; just the label from the md breakpoint up. */
const button = [
  'inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800',
  'max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:gap-0.5 max-md:self-stretch max-md:px-0.5 max-md:py-1 max-md:text-center max-md:text-[11px] max-md:leading-tight',
  'md:px-3 md:text-sm',
].join(' ')

function ActionButton({
  icon,
  label,
  accessibleName,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  /** If the full name is longer than the label. It must contain the label. */
  accessibleName?: string
  onClick: () => void
}) {
  return (
    <button type="button" className={button} onClick={onClick} aria-label={accessibleName}>
      <span aria-hidden="true" className="md:hidden">
        {icon}
      </span>
      <span>{label}</span>
    </button>
  )
}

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
          className="flex items-stretch gap-1 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:border-t max-md:border-indigo-300 max-md:bg-indigo-50 max-md:px-2 max-md:py-2 md:w-full md:flex-wrap md:gap-2 max-md:dark:border-indigo-800 max-md:dark:bg-indigo-950"
        >
          <span
            aria-live="polite"
            className="min-w-0 px-1 text-sm font-semibold max-md:self-center md:mr-auto"
          >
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
              <PlusIcon />
            </span>
            <span aria-hidden="true" className="md:hidden">
              {t('select.shortAdd')}
            </span>
            <span aria-hidden="true" className="max-md:hidden">
              {t('deck.addTo')}
            </span>
          </button>
          {onRemoveFromDeck && (
            <ActionButton
              icon={<MinusIcon />}
              label={t('deck.removeFrom')}
              onClick={onRemoveFromDeck}
            />
          )}
          {onIgnore && (
            <ActionButton
              icon={<EyeOffIcon size={20} />}
              label={t('ignore.action')}
              onClick={onIgnore}
            />
          )}
          {onUnignore && (
            <ActionButton
              icon={<EyeIcon size={20} />}
              label={t('ignore.undo')}
              onClick={onUnignore}
            />
          )}
          <ActionButton icon={<CloseIcon />} label={t('select.clear')} onClick={onClear} />
        </div>
      )}
    </div>
  )
}
