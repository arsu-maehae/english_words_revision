import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '../../i18n/index.ts'
import { parseLimit, type Range } from '../../lib/settings/validation.ts'

/** How long after the last key press a valid number is saved. */
const SAVE_AFTER_MS = 600

interface NumberSettingProps {
  label: string
  /** The saved value. */
  value: number
  range: Range
  onSave: (value: number) => void
}

/**
 * A whole number within a range. It saves by itself when typing pauses, on
 * Enter and on leaving the field; anything else is explained and not saved.
 */
export default function NumberSetting({ label, value, range, onSave }: NumberSettingProps) {
  const t = useT()
  const id = useId()
  /** What is being typed; undefined while the field shows the saved value. */
  const [draft, setDraft] = useState<string>()
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    // The saved value changed (our own save, a reset, a restore): show it.
    setSeen(value)
    if (draft !== undefined && parseLimit(draft, range) !== value) setDraft(undefined)
  }
  const typed = draft === undefined ? value : parseLimit(draft, range)
  const invalid = typed === undefined
  const pending = typed !== undefined && typed !== value ? typed : undefined

  const latest = useRef({ pending, onSave })
  useEffect(() => {
    latest.current = { pending, onSave }
  }, [pending, onSave])
  const flush = () => {
    const { pending: waiting, onSave: save } = latest.current
    latest.current.pending = undefined
    if (waiting !== undefined) save(waiting)
  }
  useEffect(() => {
    if (pending === undefined) return undefined
    const timer = setTimeout(flush, SAVE_AFTER_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [pending])
  // Leaving the page before the pause is over must not lose the number.
  useEffect(() => flush, [])

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={range.min}
          max={range.max}
          step={1}
          value={draft ?? String(value)}
          aria-invalid={invalid}
          aria-describedby={`${id}-note`}
          onChange={(event) => {
            setDraft(event.target.value)
          }}
          onBlur={flush}
          onKeyDown={(event) => {
            if (event.key === 'Enter') flush()
          }}
          className={[
            'w-28 shrink-0 rounded-lg border bg-white px-3 py-2 text-right text-base tabular-nums focus-visible:outline-2 focus-visible:outline-indigo-600 dark:bg-slate-950',
            invalid ? 'border-red-600' : 'border-slate-300 dark:border-slate-700',
          ].join(' ')}
        />
      </div>
      <p
        id={`${id}-note`}
        role={invalid ? 'alert' : undefined}
        className={
          invalid
            ? 'text-right text-sm text-red-700 dark:text-red-400'
            : 'text-right text-xs text-slate-500 dark:text-slate-400'
        }
      >
        {t(invalid ? 'settings.numberError' : 'settings.numberHint', { ...range })}
      </p>
    </div>
  )
}
