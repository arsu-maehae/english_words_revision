/** Settings: signing in, what sync is doing, and leaving. */
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { reportWriteError } from '../../components/writeError.ts'
import { formatNumber, useT, useUiLanguage, type TranslationKey } from '../../i18n/index.ts'
import {
  accountAvailable,
  loadAccount,
  useAccount,
  type AccountState,
} from '../../lib/auth/account.ts'
import type { AccountController } from '../../lib/auth/controller.ts'
import { SKEW_WARNING_MS, skewMinutes } from '../../lib/sync/clockSkew.ts'
import { Section } from '../stats/Section.tsx'
import {
  DeleteCloudDialog,
  MergeDialog,
  OtherAccountDialog,
  SignOutDialog,
} from './AccountDialogs.tsx'
import SignInForm from './SignInForm.tsx'
import { danger, muted, primary, secondary, warning } from './styles.ts'

/** Nothing at all in a build without Supabase settings. */
export default function AccountSection() {
  return accountAvailable() ? <Account /> : null
}

function useStatusText(account: AccountState): string {
  const t = useT()
  const language = useUiLanguage()
  const { status, lastSyncAt } = account
  if (status === 'synced' || status === 'idle') {
    if (lastSyncAt === undefined) return t('sync.idle')
    const time = new Date(lastSyncAt).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
    return t('sync.synced', { time })
  }
  return t(`sync.${status}`)
}

function Account() {
  const t = useT()
  const language = useUiLanguage()
  const account = useAccount()
  const status = useStatusText(account)
  const [dialog, setDialog] = useState<'signOut' | 'deleteCloud'>()
  const [message, setMessage] = useState<TranslationKey>()
  const anchor = useRef<HTMLDivElement>(null)

  // Fetched now, so that a signed-in device's state shows and signing in is quick.
  useEffect(() => {
    // A failure here is reported when something is actually asked of it.
    loadAccount().catch(() => undefined)
  }, [])

  // The header's sync icon links straight here.
  const linkedHere = useLocation().hash === '#account'
  useEffect(() => {
    const element = anchor.current
    if (linkedHere && typeof element?.scrollIntoView === 'function') element.scrollIntoView()
  }, [linkedHere])

  const act = (work: (controller: AccountController) => Promise<unknown>) => {
    setMessage(undefined)
    loadAccount().then(work).catch(reportWriteError)
  }

  const expired = account.status === 'expired'
  const skewed = account.skewMs !== undefined && Math.abs(account.skewMs) > SKEW_WARNING_MS
  const { question } = account

  return (
    <div ref={anchor} id="account" className="scroll-mt-20">
      <Section title={t('account.title')}>
        {!account.signedIn && (
          <>
            <p className={muted}>{t('account.intro')}</p>
            <p className={muted}>{t('account.stored')}</p>
            <SignInForm />
          </>
        )}

        {account.signedIn && (
          <>
            <p className="text-sm font-medium break-words">
              {t('account.signedInAs', { email: account.email ?? '' })}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className={expired || account.status === 'error' ? warning : muted}>
                {status}
              </p>
              {account.status === 'error' && (
                <button
                  type="button"
                  className={secondary}
                  onClick={() => {
                    act((controller) => controller.syncNow())
                  }}
                >
                  {t('common.retry')}
                </button>
              )}
            </div>
            <p className={muted}>
              {t('account.pending', { count: formatNumber(account.pending, language) })}
            </p>
            {skewed && (
              <p role="alert" className={warning}>
                {t('account.skew', {
                  minutes: formatNumber(skewMinutes(account.skewMs ?? 0), language),
                })}
              </p>
            )}
            {expired && (
              <>
                <p className="text-sm">{t('account.expiredBody')}</p>
                <SignInForm initialEmail={account.email} />
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primary}
                disabled={expired || account.status === 'syncing'}
                onClick={() => {
                  act((controller) => controller.syncNow())
                }}
              >
                {t('account.syncNow')}
              </button>
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  setDialog('signOut')
                }}
              >
                {t('account.signOut')}
              </button>
              <button
                type="button"
                className={danger}
                disabled={expired}
                onClick={() => {
                  setMessage(undefined)
                  setDialog('deleteCloud')
                }}
              >
                {t('account.deleteCloud')}
              </button>
            </div>
          </>
        )}

        <p role="status" className="text-sm font-medium">
          {message && t(message)}
        </p>
      </Section>

      {question?.kind === 'merge' && (
        <MergeDialog
          onConfirm={() => {
            act((controller) => controller.confirmMerge())
          }}
          onCancel={() => {
            act((controller) => controller.cancelSignIn())
          }}
        />
      )}
      {question?.kind === 'other-account' && (
        <OtherAccountDialog
          unsynced={account.pending}
          onReplace={() => {
            act((controller) => controller.replaceDeviceData())
          }}
          onCancel={() => {
            act((controller) => controller.cancelSignIn())
          }}
        />
      )}
      {dialog === 'signOut' && (
        <SignOutDialog
          unsynced={account.pending}
          neverSynced={account.lastSyncAt === undefined}
          onClose={() => {
            setDialog(undefined)
          }}
          onConfirm={(removeData) => {
            setDialog(undefined)
            act((controller) => controller.signOut({ removeData }))
          }}
        />
      )}
      {dialog === 'deleteCloud' && (
        <DeleteCloudDialog
          onClose={() => {
            setDialog(undefined)
          }}
          onConfirm={() => {
            setDialog(undefined)
            loadAccount()
              .then((controller) => controller.deleteCloudData())
              .then(() => {
                setMessage('account.deleteCloud.done')
              })
              .catch(() => {
                setMessage('account.deleteCloud.failed')
              })
          }}
        />
      )}
    </div>
  )
}
