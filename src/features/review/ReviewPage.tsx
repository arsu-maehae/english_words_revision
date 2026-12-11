import { useParams } from 'react-router-dom'
import PlaceholderPage from '../../components/PlaceholderPage.tsx'
import { PAGE_PHASE } from '../phases.ts'

export default function ReviewPage() {
  const { deckId } = useParams()
  return (
    <PlaceholderPage title="Review" phase={PAGE_PHASE.review}>
      <p className="mt-2 text-sm text-slate-500">
        Deck: <code>{deckId}</code>
      </p>
    </PlaceholderPage>
  )
}
