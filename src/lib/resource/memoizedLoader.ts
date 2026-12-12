export interface MemoizedLoader<T, Options> {
  /** Start loading, or share the load already started or finished. */
  load: (options?: Options) => Promise<T>
  /** The loaded value if loading has finished, otherwise undefined. */
  peek: () => T | undefined
  /** Forget everything. For tests. */
  reset: () => void
  /**
   * Call `listener` with the value now if it is loaded, and after every later
   * successful load. Returns a function that stops listening.
   */
  subscribe: (listener: (value: T) => void) => () => void
}

/**
 * Wrap `fetcher` so it runs once and later callers share the result. A failed
 * load is not remembered, so calling `load` again retries. `options` only
 * matter for the call that starts the load.
 */
export function createMemoizedLoader<T, Options = undefined>(
  fetcher: (options: Options | undefined) => Promise<T>,
): MemoizedLoader<T, Options> {
  let pending: Promise<T> | undefined
  let loaded: T | undefined
  const listeners = new Set<(value: T) => void>()

  return {
    load(options) {
      pending ??= fetcher(options).then(
        (value) => {
          loaded = value
          for (const listener of listeners) listener(value)
          return value
        },
        (error: unknown) => {
          pending = undefined
          throw error
        },
      )
      return pending
    },
    peek: () => loaded,
    subscribe(listener) {
      listeners.add(listener)
      if (loaded !== undefined) listener(loaded)
      return () => {
        listeners.delete(listener)
      }
    },
    reset() {
      pending = undefined
      loaded = undefined
    },
  }
}
