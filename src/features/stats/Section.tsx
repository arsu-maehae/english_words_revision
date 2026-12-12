import { useId } from 'react'

export function Section({
  title,
  aside,
  children,
}: {
  title: string
  /** Shown at the end of the heading's line. */
  aside?: React.ReactNode
  children: React.ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** One number with its name, and optionally a line under it. */
export function Figure({
  label,
  value,
  detail,
}: {
  label: string
  value: string | number
  detail?: string
}) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      {detail !== undefined && (
        <dd className="text-xs text-slate-500 tabular-nums dark:text-slate-400">{detail}</dd>
      )}
    </div>
  )
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-slate-500 dark:text-slate-400">{children}</p>
}
