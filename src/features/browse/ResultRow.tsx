import LevelBadge from '../../components/LevelBadge.tsx'
import { EyeIcon, EyeOffIcon } from '../../components/icons.tsx'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import type { DisplayEntry } from '../../lib/translations/displayEntry.ts'
import { shownForm } from '../../lib/vocab/forms.ts'
import { meaningHints } from '../../lib/vocab/listName.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import StatusIcons from './StatusIcons.tsx'

interface ResultRowProps {
  word: VocabEntry
  entry: DisplayEntry | undefined
  edited: boolean
  selected: boolean
  ignored: boolean
  onToggleIgnore: (wordId: string, ignore: boolean) => void
  onSelect: (wordId: string, selected: boolean) => void
  onOpen: (wordId: string) => void
}

/** One word in the results: a table-like row on desktop, a stacked card on mobile. */
export default function ResultRow({
  word,
  entry,
  edited,
  selected,
  ignored,
  onToggleIgnore,
  onSelect,
  onOpen,
}: ResultRowProps) {
  const t = useT()
  const shown = shownForm(word)
  const hints = meaningHints(word)
  const posNames = word.pos.map((pos) => {
    const key: TranslationKey = `pos.${pos}`
    return t(key)
  })
  const ignoreLabel = t(ignored ? 'ignore.undoWord' : 'ignore.word', { word: shown })
  return (
    <li className="flex items-stretch rounded-xl border border-slate-200 bg-white md:rounded-none md:border-0 md:border-b dark:border-slate-800 dark:bg-slate-900">
      <label className="flex w-11 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          aria-label={t('select.word', { word: shown })}
          checked={selected}
          onChange={(event) => {
            onSelect(word.id, event.target.checked)
          }}
          className="size-5 accent-indigo-600"
        />
      </label>
      <button
        type="button"
        data-row={word.id}
        onClick={() => {
          onOpen(word.id)
        }}
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 p-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600 md:grid md:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1.2fr)_4rem] dark:hover:bg-slate-800"
      >
        <span className="min-w-0 basis-full md:basis-auto">
          <span lang="en" className="block font-medium break-words">
            {shown}
          </span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {posNames.join(' · ')}
            {hints.length > 0 && <span lang="en"> ({hints.join(' · ')})</span>}
          </span>
          {word.also !== undefined && (
            <span className="block text-xs break-words text-slate-500 dark:text-slate-400">
              {t('word.also')}: <span lang="en">{word.also.join('; ')}</span>
            </span>
          )}
        </span>
        <span>{word.level !== undefined && <LevelBadge level={word.level} />}</span>
        <span
          lang="th"
          className="min-w-0 flex-1 text-sm break-words text-slate-700 dark:text-slate-300"
        >
          {entry?.thai ?? '—'}
        </span>
        <StatusIcons
          verified={entry?.verified === true}
          edited={edited}
          ignored={ignored}
          awaiting={entry === undefined}
        />
      </button>
      <button
        type="button"
        aria-label={ignoreLabel}
        title={ignoreLabel}
        onClick={() => {
          onToggleIgnore(word.id, !ignored)
        }}
        className="flex w-11 shrink-0 items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        {ignored ? <EyeIcon size={20} /> : <EyeOffIcon size={20} />}
      </button>
    </li>
  )
}
