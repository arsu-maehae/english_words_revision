import { useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useT } from '../i18n/index.ts'

interface UpdateBannerProps {
  /** Register for updates, but don't show anything (during a review). */
  quiet: boolean
  reload?: () => void
}

const reloadPage = () => {
  window.location.reload()
}

/**
 * Registers the service worker and says when a new version is waiting. The page
 * reloads only when the person asks: never by itself, not even when the update
 * was accepted in another tab.
 */
export default function UpdateBanner({ quiet, reload = reloadPage }: UpdateBannerProps) {
  const t = useT()
  const asked = useRef(false)
  /** Another tab switched to the new version; this one still runs the old. */
  const [switched, setSwitched] = useState(false)
  const {
    needRefresh: [waiting],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload() {
      if (asked.current) reload()
      else setSwitched(true)
    },
  })

  if (quiet || (!waiting && !switched)) return null

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 dark:border-indigo-800 dark:bg-indigo-950"
    >
      <p className="text-sm font-medium">{t('update.ready')}</p>
      <button
        type="button"
        onClick={() => {
          if (switched) {
            reload()
            return
          }
          asked.current = true
          void updateServiceWorker()
        }}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        {t('app.reload')}
      </button>
    </div>
  )
}
