import { useEffect, useId, useRef, useState } from 'react'
import { wordEditRepo } from '../../db/index.ts'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import { mergeDisplayEntry } from '../../lib/translations/displayEntry.ts'
import { MAX_EXAMPLE_WORDS } from '../../lib/translations/textRules.ts'
import {
  buildWordEdit,
  formFromSources,
  validateEditForm,
  type EditError,
  type EditErrors,
  type EditForm,
} from '../../lib/translations/wordEdit.ts'
import type { TranslationEntry, WordEdit } from '../../types/translation.ts'

const ERROR_KEYS: Record<EditError, TranslationKey> = {
  thaiRequired: 'edit.error.thaiRequired',
  noThaiCharacters: 'edit.error.noThaiCharacters',
  tooManyWords: 'edit.error.tooManyWords',
  verifiedNeedsThai: 'edit.error.verifiedNeedsThai',
}

const primary =
  'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600'
const secondary =
  'rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:hover:bg-slate-800'

function TextField({
  label,
  lang,
  value,
  error,
  multiline = false,
  autoFocus = false,
  onChange,
}: {
  label: string
  lang: 'en' | 'th'
  value: string
  error: EditError | undefined
  multiline?: boolean
  autoFocus?: boolean
  onChange: (value: string) => void
}) {
  const t = useT()
  const id = useId()
  const errorId = `${id}-error`
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocus) field.current?.focus()
  }, [autoFocus])
  const props = {
    id,
    ref: field,
    lang,
    value,
    'aria-invalid': error !== undefined,
    'aria-describedby': error === undefined ? undefined : errorId,
    onChange: (event: { target: { value: string } }) => {
      onChange(event.target.value)
    },
    className: [
      'w-full rounded-lg border bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-indigo-600 dark:bg-slate-950',
      error === undefined ? 'border-slate-300 dark:border-slate-700' : 'border-red-600',
    ].join(' '),
  }
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-slate-500 dark:text-slate-400">
        {label}
      </label>
      {multiline ? <textarea rows={2} {...props} /> : <input type="text" {...props} />}
      {error !== undefined && (
        <p id={errorId} role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(ERROR_KEYS[error], { max: MAX_EXAMPLE_WORDS })}
        </p>
      )}
    </div>
  )
}

function Field({ label, value, lang }: { label: string; value: string; lang: 'en' | 'th' }) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd lang={lang} className="break-words">
        {value}
      </dd>
    </div>
  )
}

interface TranslationSectionProps {
  wordId: string
  shipped: TranslationEntry | undefined
  edit: WordEdit | undefined
  /** Open with the form showing (arrived by "Save and next"). */
  startEditing: boolean
  /** Offered in the form while there is a next word. */
  onSaveAndNext: (() => void) | undefined
  /** Told whether there are unsaved changes, so closing the panel can ask first. */
  onDirtyChange: (dirty: boolean) => void
}

/** The word's translation: shown, edited, or reset to what shipped. */
export default function TranslationSection({
  wordId,
  shipped,
  edit,
  startEditing,
  onSaveAndNext,
  onDirtyChange,
}: TranslationSectionProps) {
  const t = useT()
  const entry = mergeDisplayEntry(shipped, edit)
  /** The form's contents while editing, else null. */
  const [form, setForm] = useState<EditForm | null>(() =>
    startEditing ? formFromSources(shipped, edit) : null,
  )
  const [errors, setErrors] = useState<EditErrors>({})
  const [message, setMessage] = useState<TranslationKey | undefined>(
    startEditing ? 'edit.savedPrevious' : undefined,
  )
  const editButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  const editing = form !== null

  // Back to where you were once the form goes away.
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus()
    wasEditing.current = editing
  }, [editing])

  const changed = (current: EditForm) =>
    JSON.stringify(current) !== JSON.stringify(formFromSources(shipped, edit))

  function change(patch: Partial<EditForm>) {
    if (form === null) return
    const next = { ...form, ...patch }
    setForm(next)
    // Once a problem has been shown, keep it up to date while typing.
    if (Object.keys(errors).length > 0) setErrors(validateEditForm(next, shipped))
    onDirtyChange(changed(next))
  }

  function stopEditing() {
    setForm(null)
    setErrors({})
    onDirtyChange(false)
  }

  async function save(current: EditForm, then?: () => void) {
    const problems = validateEditForm(current, shipped)
    setErrors(problems)
    if (Object.keys(problems).length > 0) return
    const next = buildWordEdit(wordId, current, shipped, Date.now())
    try {
      if (next === undefined) await wordEditRepo.remove(wordId)
      else await wordEditRepo.put(next)
      stopEditing()
      setMessage('edit.saved')
      then?.()
    } catch {
      setMessage('edit.saveError')
    }
  }

  async function reset() {
    if (!window.confirm(t('edit.resetConfirm'))) return
    try {
      await wordEditRepo.remove(wordId)
      stopEditing()
      setMessage('edit.reset.done')
      editButton.current?.focus()
    } catch {
      setMessage('edit.saveError')
    }
  }

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">{t('word.translation')}</h3>

      {form === null ? (
        <>
          {entry === undefined ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">{t('word.awaiting')}</p>
          ) : (
            <dl className="space-y-2">
              <Field label={t('word.thai')} value={entry.thai} lang="th" />
              <Field label={t('word.exampleEn')} value={entry.exampleEn ?? '—'} lang="en" />
              <Field label={t('word.exampleTh')} value={entry.exampleTh ?? '—'} lang="th" />
            </dl>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              ref={editButton}
              type="button"
              className={secondary}
              onClick={() => {
                setMessage(undefined)
                setForm(formFromSources(shipped, edit))
              }}
            >
              {t(entry === undefined ? 'edit.add' : 'edit.edit')}
            </button>
            {edit !== undefined && (
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  void reset()
                }}
              >
                {t('edit.reset')}
              </button>
            )}
          </div>
        </>
      ) : (
        <form
          noValidate
          aria-label={t('edit.formLabel')}
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void save(form)
          }}
          onKeyDown={(event) => {
            // Escape leaves the form first; a second one closes the panel.
            if (event.key === 'Escape') {
              event.preventDefault()
              if (!changed(form) || window.confirm(t('edit.discardConfirm'))) stopEditing()
            }
          }}
        >
          <TextField
            label={t('word.thai')}
            lang="th"
            autoFocus
            value={form.thai}
            error={errors.thai}
            onChange={(thai) => {
              change({ thai })
            }}
          />
          <TextField
            label={t('word.exampleEn')}
            lang="en"
            multiline
            value={form.exampleEn}
            error={errors.exampleEn}
            onChange={(exampleEn) => {
              change({ exampleEn })
            }}
          />
          <TextField
            label={t('word.exampleTh')}
            lang="th"
            multiline
            value={form.exampleTh}
            error={errors.exampleTh}
            onChange={(exampleTh) => {
              change({ exampleTh })
            }}
          />
          <div className="space-y-1">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.verified}
                onChange={(event) => {
                  change({ verified: event.target.checked })
                }}
                className="size-5 accent-indigo-600"
              />
              {t('edit.verified')}
            </label>
            {errors.verified !== undefined && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {t(ERROR_KEYS[errors.verified])}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary}>
              {t('edit.save')}
            </button>
            {onSaveAndNext && (
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  void save(form, onSaveAndNext)
                }}
              >
                {t('edit.saveNext')}
              </button>
            )}
            <button type="button" className={secondary} onClick={stopEditing}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      <p role="status" className="text-sm text-green-700 dark:text-green-400">
        {message === undefined ? '' : t(message)}
      </p>
    </section>
  )
}
