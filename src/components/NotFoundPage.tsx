import { Link } from 'react-router-dom'
import { useT } from '../i18n/index.ts'

export default function NotFoundPage() {
  const t = useT()
  return (
    <section>
      <h1 className="text-2xl font-semibold">{t('notFound.title')}</h1>
      <p className="mt-2">
        <Link to="/" className="text-indigo-600 underline dark:text-indigo-400">
          {t('notFound.back')}
        </Link>
      </p>
    </section>
  )
}
