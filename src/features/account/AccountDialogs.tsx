/** The questions the account asks before it does something. */
import { useId, useState, type ReactNode } from 'react'
import Modal from '../../components/Modal.tsx'
import { reportWriteError } from '../../components/writeError.ts'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { downloadBackup } from '../settings/useBackupDownload.ts'
import { danger, muted, primary, secondary, warning, field } from './styles.ts'

/** Typed to confirm, in every language. */
export const DELETE_WORD = 'DELETE'
/** Where to ask for a login account to be removed. A fork should use its own. */
const ISSUES_URL = 'https://github.com/arsu-maehae/english_words_revision/issues'

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <Modal labelledBy={id} onClose={onClose}>
      <div className="space-y-4">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </Modal>
  )
}

function DownloadButton({ onDone }: { onDone?: () => void }) {
  const t = useT()
  return (
    <button
      type="button"
      className={secondary}
      onClick={() => {
        downloadBackup()
          .then(() => onDone?.())
          .catch(reportWriteError)
      }}
    >
      {t('account.other.download')}
    </button>
  )
}

export function MergeDialog({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void
  onCancel: () => void
}) {
  const t = useT()
  return (
    <Dialog title={t('account.merge.title')} onClose={onCancel}>
      <p className="text-sm">{t('account.merge.body')}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondary} onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button type="button" className={primary} data-autofocus onClick={onConfirm}>
          {t('account.merge.confirm')}
        </button>
      </div>
    </Dialog>
  )
}

export function OtherAccountDialog({
  unsynced,
  onReplace,
  onCancel,
}: {
  unsynced: number
  onReplace: () => void
  onCancel: () => void
}) {
  const t = useT()
  const language = useUiLanguage()
  /** Nothing is cleared before a copy has been saved. */
  const [saved, setSaved] = useState(false)
  return (
    <Dialog title={t('account.other.title')} onClose={onCancel}>
      <p className="text-sm">{t('account.other.body')}</p>
      {unsynced > 0 && (
        <p className={warning}>
          {t('account.other.unsynced', { count: formatNumber(unsynced, language) })}
        </p>
      )}
      <DownloadButton
        onDone={() => {
          setSaved(true)
        }}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondary} data-autofocus onClick={onCancel}>
          {t('account.other.cancel')}
        </button>
        <button type="button" className={danger} disabled={!saved} onClick={onReplace}>
          {t('account.other.replace')}
        </button>
      </div>
    </Dialog>
  )
}

export function SignOutDialog({
  unsynced,
  neverSynced,
  onConfirm,
  onClose,
}: {
  unsynced: number
  neverSynced: boolean
  onConfirm: (removeData: boolean) => void
  onClose: () => void
}) {
  const t = useT()
  const language = useUiLanguage()
  const [remove, setRemove] = useState(false)
  return (
    <Dialog title={t('account.signOutDialog.title')} onClose={onClose}>
      <p className="text-sm">
        {t(remove ? 'account.signOutDialog.bodyRemove' : 'account.signOutDialog.body')}
      </p>
      <label className="flex items-start gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={remove}
          onChange={(event) => {
            setRemove(event.target.checked)
          }}
          className="mt-0.5 size-5 shrink-0 accent-indigo-600"
        />
        {t('account.signOutDialog.remove')}
      </label>
      {remove && (
        <div className="space-y-2">
          <p className={muted}>{t('account.signOutDialog.removeHint')}</p>
          {neverSynced ? (
            <p className={warning}>{t('account.signOutDialog.neverSynced')}</p>
          ) : (
            unsynced > 0 && (
              <p className={warning}>
                {t('account.signOutDialog.unsynced', {
                  count: formatNumber(unsynced, language),
                })}
              </p>
            )
          )}
          <DownloadButton />
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondary} data-autofocus onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className={remove ? danger : primary}
          onClick={() => {
            onConfirm(remove)
          }}
        >
          {t('account.signOut')}
        </button>
      </div>
    </Dialog>
  )
}

export function DeleteCloudDialog({
  onConfirm,
  onClose,
}: {
  onConfirm: () => void
  onClose: () => void
}) {
  const t = useT()
  const [typed, setTyped] = useState('')
  const ready = typed.trim() === DELETE_WORD
  return (
    <Dialog title={t('account.deleteCloud')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (ready) onConfirm()
        }}
      >
        <p className="text-sm">{t('account.deleteCloud.body')}</p>
        <p className={warning}>{t('account.deleteCloud.others')}</p>
        <p className="text-sm">
          {t('account.deleteCloud.login')}{' '}
          <a
            href={ISSUES_URL}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-indigo-700 underline dark:text-indigo-300"
          >
            {t('account.deleteCloud.how')}
          </a>
        </p>
        <label className="block text-sm font-medium">
          {t('account.deleteCloud.type')}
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
            className={field}
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondary} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={!ready}
            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('account.deleteCloud')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
