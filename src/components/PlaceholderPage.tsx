interface PlaceholderPageProps {
  title: string
  /** Phase of the project that builds this page. */
  phase: number
  children?: React.ReactNode
}

/** Stand-in for a page that a later phase builds. */
export default function PlaceholderPage({ title, phase, children }: PlaceholderPageProps) {
  return (
    <section>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-400">
        Coming in Phase {phase}. This page is a placeholder.
      </p>
      {children}
    </section>
  )
}
