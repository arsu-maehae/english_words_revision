import { useParams } from 'react-router-dom'
import { useT } from '../../i18n/index.ts'
import PlaceholderPage from '../../components/PlaceholderPage.tsx'
import { PAGE_PHASE } from '../phases.ts'

export default function ReviewPage() {
  const { deckId } = useParams()
  const t = useT()
  return (
    <PlaceholderPage title={t('review.title')} phase={PAGE_PHASE.review}>
      <p className="mt-2 text-sm text-slate-500">
        {t('review.deck')} <code>{deckId}</code>
      </p>
    </PlaceholderPage>
  )
}
