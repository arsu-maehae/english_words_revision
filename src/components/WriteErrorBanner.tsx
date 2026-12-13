import { useT } from '../i18n/index.ts'
import { clearWriteError, useWriteError } from './writeError.ts'

/** Says that the last action was not saved. Fixed, so it shows wherever you have scrolled to. */
export default function WriteErrorBanner() {
  const t = useT()
  if (!useWriteError()) return null
  return (
    <div
      role="alert"
      className="fixed inset-x-4 top-16 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-800 shadow-lg dark:border-red-900 dark:bg-red-950 dark:text-red-200"
    >
      <p>{t('error.write')}</p>
      <button
        type="button"
        onClick={clearWriteError}
        className="min-h-11 shrink-0 font-medium underline focus-visible:outline-2 focus-visible:outline-red-600"
      >
        {t('error.dismiss')}
      </button>
    </div>
  )
}
