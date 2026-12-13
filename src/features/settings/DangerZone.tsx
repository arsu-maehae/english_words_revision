import { useId, useState } from 'react'
import Modal from '../../components/Modal.tsx'
import { reportWriteError } from '../../components/writeError.ts'
import { countData, deleteAllData, resetProgress, type DataCounts } from '../../db/dataRepo.ts'
import { isSignedIn } from '../../db/syncStateRepo.ts'
import { formatNumber, useT, useUiLanguage, type TranslationKey } from '../../i18n/index.ts'
import { Section } from '../stats/Section.tsx'

/** Typed to confirm, in every language. */
const CONFIRM_WORD = 'RESET'

const ACTIONS = {
  progress: {
    title: 'settings.reset.title',
    body: 'settings.reset.body',
    done: 'settings.reset.done',
    cloud: 'settings.reset.cloud',
    deletes: ['cards', 'reviewLogs'],
    run: resetProgress,
  },
  everything: {
    title: 'settings.delete.title',
    body: 'settings.delete.body',
    done: 'settings.delete.done',
    cloud: 'settings.delete.cloud',
    deletes: ['cards', 'reviewLogs', 'customDecks', 'wordEdits', 'ignoredWords'],
    run: deleteAllData,
  },
} as const satisfies Record<
  string,
  {
    title: TranslationKey
    body: TranslationKey
    done: TranslationKey
    /** Added to the dialog while signed in. */
    cloud: TranslationKey
    deletes: readonly (keyof DataCounts)[]
    run: () => Promise<void>
  }
>

type Action = keyof typeof ACTIONS

const danger =
  'rounded-lg border border-red-600 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600 dark:text-red-400 dark:hover:bg-red-950'

function ConfirmDialog({
  action,
  counts,
  signedIn,
  onConfirm,
  onClose,
}: {
  action: Action
  counts: DataCounts
  signedIn: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const t = useT()
  const language = useUiLanguage()
  const id = useId()
  const [typed, setTyped] = useState('')
  const { title, body, cloud, deletes } = ACTIONS[action]
  const ready = typed.trim() === CONFIRM_WORD

  return (
    <Modal labelledBy={`${id}-title`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (ready) onConfirm()
        }}
      >
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {t(title)}
        </h2>
        <p className="text-sm">{t(body)}</p>
        {signedIn && (
          <p className="text-sm font-medium text-red-700 dark:text-red-400">{t(cloud)}</p>
        )}
        <div className="text-sm">
          <p className="font-medium">{t('settings.willDelete')}</p>
          <ul className="mt-1 list-disc pl-5 tabular-nums">
            {deletes.map((key) => (
              <li key={key}>
                {t(`settings.count.${key}`, { count: formatNumber(counts[key], language) })}
              </li>
            ))}
            {action === 'everything' && <li>{t('settings.count.settings')}</li>}
          </ul>
        </div>
        <label className="block text-sm font-medium">
          {t('settings.typeReset')}
          <input
            type="text"
            data-autofocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-red-600 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>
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
            disabled={!ready}
            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t(title)}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** The two ways of deleting data. Each shows what will go, and needs "RESET". */
export default function DangerZone() {
  const t = useT()
  const [open, setOpen] = useState<{ action: Action; counts: DataCounts; signedIn: boolean }>()
  const [done, setDone] = useState<TranslationKey>()

  return (
    <Section title={t('settings.danger')}>
      {(Object.keys(ACTIONS) as Action[]).map((action) => (
        <div key={action} className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 basis-60 text-sm text-slate-600 dark:text-slate-400">
            {t(ACTIONS[action].body)}
          </p>
          <button
            type="button"
            className={danger}
            onClick={() => {
              setDone(undefined)
              Promise.all([countData(), isSignedIn()])
                .then(([counts, signedIn]) => {
                  setOpen({ action, counts, signedIn })
                })
                .catch(reportWriteError)
            }}
          >
            {t(ACTIONS[action].title)}
          </button>
        </div>
      ))}
      <p role="status" className="text-sm font-medium">
        {done && t(done)}
      </p>
      {open && (
        <ConfirmDialog
          action={open.action}
          counts={open.counts}
          signedIn={open.signedIn}
          onClose={() => {
            setOpen(undefined)
          }}
          onConfirm={() => {
            const { run, done: message } = ACTIONS[open.action]
            setOpen(undefined)
            run()
              .then(() => {
                setDone(message)
              })
              .catch(reportWriteError)
          }}
        />
      )}
    </Section>
  )
}
