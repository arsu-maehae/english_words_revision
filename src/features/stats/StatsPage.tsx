import { useT } from '../../i18n/index.ts'
import PlaceholderPage from '../../components/PlaceholderPage.tsx'
import { PAGE_PHASE } from '../phases.ts'

export default function StatsPage() {
  const t = useT()
  return <PlaceholderPage title={t('stats.title')} phase={PAGE_PHASE.stats} />
}
