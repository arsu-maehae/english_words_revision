import { useT } from '../../i18n/index.ts'
import PlaceholderPage from '../../components/PlaceholderPage.tsx'
import { PAGE_PHASE } from '../phases.ts'

export default function SettingsPage() {
  const t = useT()
  return <PlaceholderPage title={t('settings.title')} phase={PAGE_PHASE.settings} />
}
