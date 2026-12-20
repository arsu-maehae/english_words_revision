import { useId, useState } from 'react'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import { STATUSES, type BrowseFilters } from '../../lib/browse/filters.ts'
import type { Deck } from '../../types/deck.ts'
import { LEVELS, PARTS_OF_SPEECH } from '../../types/vocab.ts'

interface Option {
  value: string
  label: string
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string | undefined
  options: Option[]
  onChange: (value: string) => void
}) {
  const t = useT()
  return (
    <label className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
      {label}
      <select
        value={value ?? ''}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="">{t('browse.any')}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

interface FilterPanelProps {
  filters: BrowseFilters
  decks: readonly Deck[]
  /** The word lists to choose from: only those the vocabulary has. */
  lists: readonly { value: string; label: string }[]
  onChange: (filters: BrowseFilters) => void
}

/** The filters: always visible from md up, behind a button on mobile. */
export default function FilterPanel({ filters, decks, lists, onChange }: FilterPanelProps) {
  const t = useT()
  const id = useId()
  const [open, setOpen] = useState(false)
  const active = Object.values(filters).filter((value) => value !== undefined).length

  function set(key: keyof BrowseFilters, value: string) {
    const entries = Object.entries({ ...filters, [key]: value })
    // The <select>s only offer valid values; "Any" is the empty string.
    onChange(Object.fromEntries(entries.filter(([, v]) => v !== '')))
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen((value) => !value)
          }}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium md:hidden dark:border-slate-700"
        >
          {active === 0 ? t('browse.filters') : t('browse.filtersCount', { count: active })}
        </button>
        {active > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange({})
            }}
            className="text-sm font-medium text-indigo-600 underline dark:text-indigo-400"
          >
            {t('browse.clearFilters')}
          </button>
        )}
      </div>
      <div
        id={id}
        className={[open ? 'grid' : 'hidden', 'grid-cols-2 gap-2 md:grid md:grid-cols-5'].join(' ')}
      >
        <Select
          label={t('browse.filter.list')}
          value={filters.list}
          options={[...lists]}
          onChange={(value) => {
            set('list', value)
          }}
        />
        <Select
          label={t('browse.filter.level')}
          value={filters.level}
          options={LEVELS.map((level) => ({ value: level, label: level }))}
          onChange={(value) => {
            set('level', value)
          }}
        />
        <Select
          label={t('browse.filter.pos')}
          value={filters.pos}
          options={PARTS_OF_SPEECH.map((pos) => {
            const key: TranslationKey = `pos.${pos}`
            return { value: pos, label: t(key) }
          })}
          onChange={(value) => {
            set('pos', value)
          }}
        />
        <Select
          label={t('browse.filter.status')}
          value={filters.status}
          options={STATUSES.map((status) => {
            const key: TranslationKey = `browse.status.${status}`
            return { value: status, label: t(key) }
          })}
          onChange={(value) => {
            set('status', value)
          }}
        />
        <Select
          label={t('browse.filter.deck')}
          value={filters.deck}
          options={decks.map((deck) => ({ value: deck.id, label: deck.name }))}
          onChange={(value) => {
            set('deck', value)
          }}
        />
      </div>
    </div>
  )
}
