import { useT } from '../../i18n/index.ts'
import PlaceholderPage from '../../components/PlaceholderPage.tsx'
import { PAGE_PHASE } from '../phases.ts'

export default function SettingsPage() {
  const t = useT()
  return (
    <PlaceholderPage title={t('settings.title')} phase={PAGE_PHASE.settings}>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
        {t('settings.translationNote')}
      </p>
    </PlaceholderPage>
  )
}
