/** The header's sign of what sync is doing. Only there while signed in; it never moves. */
import { Link } from 'react-router-dom'
import { useT, type TranslationKey } from '../i18n/index.ts'
import { useAccount, type AccountStatus } from '../lib/auth/account.ts'
import { CloudAlertIcon, CloudIcon, CloudOffIcon, CloudSyncIcon } from './icons.tsx'

const STATUS: Record<AccountStatus, { label: TranslationKey; icon: typeof CloudIcon }> = {
  idle: { label: 'sync.idle', icon: CloudIcon },
  syncing: { label: 'sync.syncing', icon: CloudSyncIcon },
  synced: { label: 'sync.short.synced', icon: CloudIcon },
  offline: { label: 'sync.offline', icon: CloudOffIcon },
  expired: { label: 'sync.expired', icon: CloudAlertIcon },
  error: { label: 'sync.error', icon: CloudAlertIcon },
}

export default function SyncStatusIcon() {
  const t = useT()
  const { signedIn, status } = useAccount()
  if (!signedIn) return null
  const { label, icon: Icon } = STATUS[status]
  const name = t('sync.iconLabel', { status: t(label) })
  const attention = status === 'expired' || status === 'error'
  return (
    <Link
      to="/settings#account"
      aria-label={name}
      title={name}
      data-status={status}
      className={[
        'rounded-md p-1.5 focus-visible:outline-2 focus-visible:outline-indigo-600',
        attention ? 'text-orange-600 dark:text-orange-400' : 'text-slate-500 dark:text-slate-400',
      ].join(' ')}
    >
      <Icon />
    </Link>
  )
}
