import { Component, Suspense, type ReactNode } from 'react'
import { useT } from '../i18n/index.ts'
import StatusMessage from './StatusMessage.tsx'

function PageLoading() {
  const t = useT()
  return <StatusMessage title={t('common.loading')} />
}

function PageFailed() {
  const t = useT()
  return (
    <StatusMessage role="alert" title={t('app.pageError')}>
      <button
        type="button"
        onClick={() => {
          window.location.reload()
        }}
        className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
      >
        {t('app.reload')}
      </button>
    </StatusMessage>
  )
}

/**
 * Around a page whose code is loaded when first visited: a loading note while
 * it arrives, and a way out if it can't (offline, or the app was redeployed and
 * the old files are gone). Give it a `key` per page so that leaving resets it.
 */
export default class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (this.state.failed) return <PageFailed />
    return <Suspense fallback={<PageLoading />}>{this.props.children}</Suspense>
  }
}
