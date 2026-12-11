import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2">
        <Link to="/" className="text-indigo-600 underline dark:text-indigo-400">
          Back to Home
        </Link>
      </p>
    </section>
  )
}
