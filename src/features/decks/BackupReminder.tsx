import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { CloseIcon } from '../../components/icons.tsx'
import { reviewLogRepo, settingsRepo } from '../../db/index.ts'
import { useT } from '../../i18n/index.ts'
import { shouldRemindBackup } from '../../lib/backup/reminder.ts'
import { useNow } from './useNow.ts'

/** Suggests a backup once there is real history and no recent export. */
export default function BackupReminder() {
  const t = useT()
  const now = useNow()
  const reviews = useLiveQuery(() => reviewLogRepo.count(), [])
  const settings = useLiveQuery(() => settingsRepo.get(), [])

  if (reviews === undefined || !settings) return null
  const show = shouldRemindBackup({
    reviews,
    lastBackupAt: settings.lastBackupAt,
    dismissedAt: settings.backupReminderDismissedAt,
    now,
  })
  if (!show) return null

  return (
    <aside
      aria-label={t('backup.reminder.title')}
      className="flex items-start gap-2 rounded-xl border border-orange-300 bg-orange-50 p-4 dark:border-orange-800 dark:bg-orange-950/40"
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t('backup.reminder.title')}</p>
        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
          {t('backup.reminder.why')}
        </p>
        <Link
          to="/settings#backup"
          className="mt-2 inline-block text-sm font-medium text-indigo-700 underline dark:text-indigo-300"
        >
          {t('backup.reminder.link')}
        </Link>
      </div>
      <button
        type="button"
        aria-label={t('backup.reminder.dismiss')}
        onClick={() => {
          // The time of the click, not the minute-old `now`.
          void settingsRepo.update({ backupReminderDismissedAt: Date.now() })
        }}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:hover:bg-orange-900"
      >
        <CloseIcon />
      </button>
    </aside>
  )
}
