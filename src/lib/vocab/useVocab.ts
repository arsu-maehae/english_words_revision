import { useEffect, useState } from 'react'
import { loadVocab, peekVocab } from './loadVocab.ts'
import type { LoadedVocab } from './validateVocab.ts'

export type VocabState =
  { status: 'loading' } | { status: 'error'; error: Error } | { status: 'ready'; data: LoadedVocab }

/**
 * Load the vocabulary and expose loading / error / ready states.
 * `retry` tries again after an error. Loading is memoized, so any number of
 * components can call this and the file is still fetched once.
 */
export function useVocab(): VocabState & { retry: () => void } {
  const [state, setState] = useState<VocabState>(() => {
    const cached = peekVocab()
    return cached ? { status: 'ready', data: cached } : { status: 'loading' }
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadVocab().then(
      (data) => {
        if (!cancelled) setState({ status: 'ready', data })
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            error: error instanceof Error ? error : new Error(String(error)),
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }
  return { ...state, retry }
}
