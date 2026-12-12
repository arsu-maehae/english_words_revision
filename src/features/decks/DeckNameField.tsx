import { useId } from 'react'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import { MAX_DECK_NAME, type DeckNameError } from '../../lib/decks/deckName.ts'

const ERRORS: Record<DeckNameError, TranslationKey> = {
  required: 'deck.error.required',
  tooLong: 'deck.error.tooLong',
  duplicate: 'deck.error.duplicate',
}

interface DeckNameFieldProps {
  value: string
  error: DeckNameError | undefined
  autoFocus?: boolean
  onChange: (value: string) => void
}

/** The deck name input with its inline error. */
export default function DeckNameField({
  value,
  error,
  autoFocus = false,
  onChange,
}: DeckNameFieldProps) {
  const t = useT()
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-slate-500 dark:text-slate-400">
        {t('deck.name')}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        // Modal focuses the element with data-autofocus when it opens.
        data-autofocus={autoFocus || undefined}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        className={[
          'w-full rounded-lg border bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-indigo-600 dark:bg-slate-950',
          error === undefined ? 'border-slate-300 dark:border-slate-700' : 'border-red-600',
        ].join(' ')}
      />
      {error !== undefined && (
        <p id={errorId} role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(ERRORS[error], { max: MAX_DECK_NAME })}
        </p>
      )}
    </div>
  )
}
