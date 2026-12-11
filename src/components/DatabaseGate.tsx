import { useEffect, useState, type ReactNode } from 'react'
import { initDatabase } from '../db/index.ts'
import { I18nProvider, useDocumentLanguage, useT, useUiLanguage } from '../i18n/index.ts'
import StatusMessage from './StatusMessage.tsx'

type GateState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

/**
 * Opens IndexedDB (creating the settings row on first launch) before showing
 * the app. If IndexedDB is unusable, e.g. in some private-browsing modes, shows
 * a friendly message instead of crashing.
 */
export default function DatabaseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>({ status: 'loading' })
  // Settings aren't readable yet, so until the database is ready the browser's language is used.
  const t = useT()
  const browserLanguage = useUiLanguage()
  useDocumentLanguage(state.status === 'ready' ? undefined : browserLanguage)

  useEffect(() => {
    let cancelled = false
    initDatabase().then(
      () => {
        if (!cancelled) setState({ status: 'ready' })
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : String(error),
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (state.status === 'loading') {
    return <StatusMessage fullPage title={t('common.loading')} />
  }
  if (state.status === 'error') {
    return (
      <StatusMessage fullPage role="alert" title={t('gate.errorTitle')}>
        <p>{t('gate.errorBody')}</p>
        <p className="mt-2">{t('gate.errorHint')}</p>
        <p className="mt-4 text-xs text-slate-500">
          {t('gate.errorDetails', { message: state.message })}
        </p>
      </StatusMessage>
    )
  }
  return <I18nProvider>{children}</I18nProvider>
}
