import { reportWriteError } from '../../components/writeError.ts'
import { settingsRepo } from '../../db/index.ts'
import { useT } from '../../i18n/index.ts'
import type { Settings } from '../../types/settings.ts'

/**
 * Three sentences for a first visit: until dismissed, or the first review.
 * Takes the data as props, so it is there from Home's first paint and doesn't
 * push the decks down a moment later.
 */
export default function WelcomeCard({
  reviews,
  settings,
  onDismiss,
}: {
  reviews: number
  settings: Settings
  /** The card and its button are about to go: move focus on. */
  onDismiss: () => void
}) {
  const t = useT()

  if (reviews !== 0 || settings.welcomeDismissedAt !== undefined) return null

  return (
    <section
      aria-labelledby="welcome-heading"
      className="rounded-xl border border-indigo-300 bg-white p-4 dark:border-indigo-800 dark:bg-slate-900"
    >
      <h2 id="welcome-heading" className="text-xl font-semibold">
        {t('welcome.title')}
      </h2>
      <p className="mt-2 text-sm">{t('welcome.what')}</p>
      <p className="mt-1 text-sm font-medium">{t('welcome.start')}</p>
      <p className="mt-1 text-sm">{t('welcome.backup')}</p>
      <button
        type="button"
        onClick={() => {
          onDismiss()
          settingsRepo.update({ welcomeDismissedAt: Date.now() }).catch(reportWriteError)
        }}
        className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        {t('welcome.dismiss')}
      </button>
    </section>
  )
}
