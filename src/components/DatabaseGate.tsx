import { useEffect, useState, type ReactNode } from 'react'
import { initDatabase } from '../db/index.ts'
import StatusMessage from './StatusMessage.tsx'

type GateState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

/**
 * Opens IndexedDB (creating the settings row on first launch) before showing
 * the app. If IndexedDB is unusable, e.g. in some private-browsing modes, shows
 * a friendly message instead of crashing.
 */
export default function DatabaseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    initDatabase().then(
      () => {
        if (!cancelled) setState({ status: 'ready' })
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : String(error),
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (state.status === 'loading') {
    return <StatusMessage fullPage title="Loading…" />
  }
  if (state.status === 'error') {
    return (
      <StatusMessage fullPage role="alert" title="Can’t save your progress here">
        <p>
          Vocab SRS keeps your study progress in your browser’s own storage (IndexedDB), and it
          isn’t available right now. This can happen in some private-browsing modes.
        </p>
        <p className="mt-2">Try a regular (non-private) window, or another browser.</p>
        <p className="mt-4 text-xs text-slate-500">Details: {state.message}</p>
      </StatusMessage>
    )
  }
  return <>{children}</>
}
