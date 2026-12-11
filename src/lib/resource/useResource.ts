import { useEffect, useState } from 'react'

export type ResourceState<T> =
  { status: 'loading' } | { status: 'error'; error: Error } | { status: 'ready'; data: T }

/**
 * Load a resource and expose loading / error / ready states. `retry` tries
 * again after an error. `peek` lets a component that mounts after the load
 * has finished start in the ready state instead of flashing "loading".
 * `load` and `peek` must be stable (module-level) functions.
 */
export function useResource<T>(
  load: () => Promise<T>,
  peek: () => T | undefined,
): ResourceState<T> & { retry: () => void } {
  const [state, setState] = useState<ResourceState<T>>(() => {
    const cached = peek()
    return cached === undefined ? { status: 'loading' } : { status: 'ready', data: cached }
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    load().then(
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
  }, [attempt, load])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }
  return { ...state, retry }
}
