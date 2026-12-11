import type { ReactNode } from 'react'

interface StatusMessageProps {
  title: string
  children?: ReactNode
  /** Fill the whole screen (used before the app shell can render). */
  fullPage?: boolean
  /** `alert` for errors, `status` for progress. */
  role?: 'alert' | 'status'
}

/** A centred title + explanation, for loading and error states. */
export default function StatusMessage({
  title,
  children,
  fullPage = false,
  role = 'status',
}: StatusMessageProps) {
  return (
    <div
      role={role}
      className={[
        'flex flex-col items-center justify-center gap-2 px-4 text-center',
        fullPage
          ? 'min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100'
          : 'py-16',
      ].join(' ')}
    >
      <h1 className="text-xl font-semibold">{title}</h1>
      {children && <div className="max-w-md text-slate-600 dark:text-slate-400">{children}</div>}
    </div>
  )
}
