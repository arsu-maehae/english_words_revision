import { useId, useState } from 'react'
import Modal from '../../components/Modal.tsx'
import { useT } from '../../i18n/index.ts'
import { deckNameError, type DeckNameError } from '../../lib/decks/deckName.ts'
import type { Deck } from '../../types/deck.ts'
import DeckNameField from './DeckNameField.tsx'

export interface DeckFields {
  name: string
  description: string
}

interface DeckFormDialogProps {
  title: string
  submitLabel: string
  /** Every deck, for the uniqueness check. */
  decks: readonly Deck[]
  /** The deck being renamed, if any. */
  editing?: { id: string; name: string; description: string }
  onSubmit: (fields: DeckFields) => Promise<void>
  onClose: () => void
}

/** Name and description of a new or existing deck. */
export default function DeckFormDialog({
  title,
  submitLabel,
  decks,
  editing,
  onSubmit,
  onClose,
}: DeckFormDialogProps) {
  const t = useT()
  const titleId = useId()
  const descriptionId = useId()
  const [name, setName] = useState(editing?.name ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [error, setError] = useState<DeckNameError>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy) return
    const problem = deckNameError(name, decks, editing?.id)
    setError(problem)
    if (problem !== undefined) return
    setBusy(true)
    try {
      await onSubmit({ name: name.trim(), description: description.trim() })
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Modal labelledBy={titleId} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <h2 id={titleId} className="text-xl font-semibold">
          {title}
        </h2>
        <DeckNameField
          value={name}
          error={error}
          autoFocus
          onChange={(value) => {
            setName(value)
            if (error !== undefined) setError(deckNameError(value, decks, editing?.id))
          }}
        />
        <div className="space-y-1">
          <label
            htmlFor={descriptionId}
            className="block text-xs text-slate-500 dark:text-slate-400"
          >
            {t('deck.description')}
          </label>
          <textarea
            id={descriptionId}
            rows={2}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value)
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        {failed && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {t('edit.saveError')}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
