import { useEffect, useState } from 'react'
import { useT } from '../../i18n/index.ts'

/** How long typing has to pause before the search runs. */
const SEARCH_DEBOUNCE_MS = 200

interface SearchBoxProps {
  /** The search text currently applied (from the URL). */
  value: string
  /** Called with the new text once typing pauses. */
  onSearch: (text: string) => void
}

export default function SearchBox({ value, onSearch }: SearchBoxProps) {
  const t = useT()
  const [draft, setDraft] = useState(value)
  const [seen, setSeen] = useState(value)
  // The URL changed by itself (back button, a link): show what it says.
  if (value !== seen) {
    setSeen(value)
    setDraft(value)
  }

  useEffect(() => {
    if (draft === value) return
    const id = setTimeout(() => {
      onSearch(draft)
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(id)
    }
  }, [draft, value, onSearch])

  return (
    <label className="block">
      <span className="sr-only">{t('browse.search')}</span>
      <input
        type="search"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
        }}
        placeholder={t('browse.searchPlaceholder')}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-900"
      />
    </label>
  )
}
