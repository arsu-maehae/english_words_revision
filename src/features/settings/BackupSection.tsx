import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { reportWriteError } from '../../components/writeError.ts'
import { restoreBackup, schemaVersion } from '../../db/backupRepo.ts'
import { isSignedIn } from '../../db/syncStateRepo.ts'
import { formatNumber, useT, useUiLanguage, type TranslationKey } from '../../i18n/index.ts'
import { BACKUP_TABLES, countUnknownCards, type Backup } from '../../lib/backup/format.ts'
import { syncBeforeRestore, useAccount } from '../../lib/auth/account.ts'
import { parseBackup, type BackupProblem } from '../../lib/backup/validateBackup.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { Section } from '../stats/Section.tsx'
import { downloadBackup } from './useBackupDownload.ts'

const PROBLEMS: Record<BackupProblem['kind'], TranslationKey> = {
  notJson: 'backup.error.notJson',
  wrongFormat: 'backup.error.wrongFormat',
  newerVersion: 'backup.error.newerVersion',
  invalid: 'backup.error.invalid',
}

const primary =
  'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-40'
const secondary =
  'rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:hover:bg-slate-800'

type State =
  | { step: 'idle'; message?: TranslationKey }
  | { step: 'rejected'; fileName: string; problem: BackupProblem }
  | { step: 'preview'; fileName: string; backup: Backup; signedIn: boolean }
  | { step: 'restoring' }

/**
 * Export everything to a file, or restore one: replacing everything, or merging
 * while signed in.
 */
export default function BackupSection({ lastBackupAt }: { lastBackupAt: number | undefined }) {
  const t = useT()
  const language = useUiLanguage()
  const vocab = useVocab()
  const synced = useAccount().signedIn
  const [state, setState] = useState<State>({ step: 'idle' })
  const [saveFirst, setSaveFirst] = useState(true)
  const anchor = useRef<HTMLDivElement>(null)
  const date = (time: number) =>
    new Date(time).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  // Home's reminder links straight here.
  const linkedHere = useLocation().hash === '#backup'
  useEffect(() => {
    const element = anchor.current
    if (linkedHere && typeof element?.scrollIntoView === 'function') element.scrollIntoView()
  }, [linkedHere])

  async function choose(file: File) {
    const parsed = parseBackup(await file.text(), schemaVersion())
    const signedIn = await isSignedIn()
    setSaveFirst(true)
    setState(
      parsed.ok
        ? { step: 'preview', fileName: file.name, backup: parsed.backup, signedIn }
        : { step: 'rejected', fileName: file.name, problem: parsed.problem },
    )
  }

  async function restore(backup: Backup, signedIn: boolean) {
    setState({ step: 'restoring' })
    try {
      // So that newer changes and deletions elsewhere are known to the merge.
      const caughtUp = signedIn ? await syncBeforeRestore() : true
      if (saveFirst) await downloadBackup()
      const result = await restoreBackup(backup)
      const merged = caughtUp ? 'backup.merged' : 'backup.mergedUnsynced'
      setState({ step: 'idle', message: result === 'merged' ? merged : 'backup.restored' })
    } catch {
      setState({ step: 'idle', message: 'backup.restoreFailed' })
    }
  }

  const unknown =
    state.step === 'preview' && vocab.status === 'ready'
      ? countUnknownCards(state.backup.data.cards, vocab.data.byId)
      : 0

  return (
    <div ref={anchor} id="backup" className="scroll-mt-20">
      <Section title={t('backup.title')}>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t(synced ? 'backup.whySynced' : 'backup.why')}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            {lastBackupAt === undefined
              ? t('backup.never')
              : t('backup.last', { date: date(lastBackupAt) })}
          </p>
          <button
            type="button"
            className={primary}
            onClick={() => {
              setState({ step: 'idle' })
              downloadBackup().catch(reportWriteError)
            }}
          >
            {t('backup.export')}
          </button>
        </div>

        {/* The label is the button: the browser's own file control can't be translated. */}
        <label
          className={`${secondary} inline-block cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-indigo-600 has-disabled:opacity-40`}
        >
          {t('backup.restoreFrom')}
          <input
            type="file"
            accept=".json,application/json"
            disabled={state.step === 'restoring'}
            onChange={(event) => {
              const file = event.target.files?.[0]
              // So that choosing the same file again is noticed.
              event.target.value = ''
              if (file) void choose(file)
            }}
            className="sr-only"
          />
        </label>

        {state.step === 'rejected' && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {state.fileName}:{' '}
            {t(PROBLEMS[state.problem.kind], {
              where: state.problem.kind === 'invalid' ? state.problem.where : '',
            })}{' '}
            {t('backup.unchanged')}
          </p>
        )}

        {state.step === 'preview' && (
          <div
            role="group"
            aria-label={t('backup.preview')}
            className="space-y-3 rounded-lg border border-indigo-300 p-3 dark:border-indigo-800"
          >
            <p className="text-sm font-medium break-words">
              {state.fileName} ·{' '}
              {t('backup.from', { date: date(Date.parse(state.backup.exportedAt)) })}
            </p>
            <ul className="text-sm tabular-nums">
              {BACKUP_TABLES.filter((table) => table !== 'settings').map((table) => (
                <li key={table}>
                  {t(`settings.count.${table}`, {
                    count: formatNumber(state.backup.counts[table], language),
                  })}
                </li>
              ))}
            </ul>
            {unknown > 0 && (
              <p className="text-sm text-orange-700 dark:text-orange-400">
                {t('backup.unknownCards', { count: formatNumber(unknown, language) })}
              </p>
            )}
            <p className="text-sm font-medium">
              {t(state.signedIn ? 'backup.merges' : 'backup.replaces')}
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={saveFirst}
                onChange={(event) => {
                  setSaveFirst(event.target.checked)
                }}
                className="mt-0.5 size-5 shrink-0 accent-indigo-600"
              />
              {t('backup.saveFirst')}
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  setState({ step: 'idle' })
                }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className={primary}
                onClick={() => {
                  void restore(state.backup, state.signedIn)
                }}
              >
                {t(state.signedIn ? 'backup.merge' : 'backup.replace')}
              </button>
            </div>
          </div>
        )}

        <p role="status" className="text-sm font-medium">
          {state.step === 'restoring' && t('backup.restoring')}
          {state.step === 'idle' && state.message && t(state.message)}
        </p>
      </Section>
    </div>
  )
}
