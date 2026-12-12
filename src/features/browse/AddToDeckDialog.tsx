import { useId, useState } from 'react'
import Modal from '../../components/Modal.tsx'
import { deckRepo } from '../../db/index.ts'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { deckNameError, type DeckNameError } from '../../lib/decks/deckName.ts'
import type { CustomDeck, Deck } from '../../types/deck.ts'
import DeckNameField from '../decks/DeckNameField.tsx'

/** The radio value for "make a new deck". */
const NEW = ''

interface AddToDeckDialogProps {
  wordIds: readonly string[]
  customDecks: readonly CustomDeck[]
  /** Every deck, for the uniqueness check of a new name. */
  decks: readonly Deck[]
  /** Called after saving, with the deck's name and how many words were new to it. */
  onAdded: (deckName: string, added: number) => void
  onClose: () => void
}

/** Put the selected words into a deck: an existing one, or a new one. */
export default function AddToDeckDialog({
  wordIds,
  customDecks,
  decks,
  onAdded,
  onClose,
}: AddToDeckDialogProps) {
  const t = useT()
  const language = useUiLanguage()
  const titleId = useId()
  const [target, setTarget] = useState(customDecks[0]?.id ?? NEW)
  const [name, setName] = useState('')
  const [error, setError] = useState<DeckNameError>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy) return
    const problem = target === NEW ? deckNameError(name, decks) : undefined
    setError(problem)
    if (problem !== undefined) return
    setBusy(true)
    try {
      if (target === NEW) {
        const deck = await deckRepo.createDeck({ name: name.trim(), wordIds: [...wordIds] })
        onAdded(deck.name, deck.wordIds.length)
      } else {
        const added = await deckRepo.addWords(target, wordIds)
        onAdded(customDecks.find((deck) => deck.id === target)?.name ?? '', added)
      }
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  const choices = [
    ...customDecks.map((deck) => ({ id: deck.id, label: deck.name })),
    { id: NEW, label: t('deck.new') },
  ]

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
          {t(wordIds.length === 1 ? 'deck.addTitleOne' : 'deck.addTitle', {
            count: formatNumber(wordIds.length, language),
          })}
        </h2>
        <fieldset className="max-h-60 space-y-1 overflow-y-auto">
          <legend className="sr-only">{t('deck.choose')}</legend>
          {choices.map((choice) => (
            <label key={choice.id} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="deck"
                checked={target === choice.id}
                onChange={() => {
                  setTarget(choice.id)
                  setError(undefined)
                }}
                className="size-5 accent-indigo-600"
              />
              <span className="min-w-0 break-words">{choice.label}</span>
            </label>
          ))}
        </fieldset>
        {target === NEW && (
          <DeckNameField
            value={name}
            error={error}
            onChange={(value) => {
              setName(value)
              if (error !== undefined) setError(deckNameError(value, decks))
            }}
          />
        )}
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
            {t('deck.add')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
