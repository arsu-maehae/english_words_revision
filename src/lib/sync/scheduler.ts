/**
 * When to sync. The account controller wires these to the app:
 *
 * - `start()` right after sign-in, and on app start when signed in;
 * - `localChange()` when something new waits in the outbox (debounced);
 * - `online()` when the connection or the tab comes back;
 * - `tick()` every few minutes;
 * - `syncNow()` from a "Sync now" button.
 *
 * A failed round is retried with growing pauses, never in a tight loop.
 */
import type { SyncEngine, SyncResult } from './engine.ts'

export const DEBOUNCE_MS = 5_000
export const FIRST_RETRY_MS = 30_000
export const MAX_RETRY_MS = 15 * 60_000

export interface SyncScheduler {
  start(): void
  localChange(): void
  online(): void
  /** The periodic nudge. It leaves a pause between retries alone. */
  tick(): void
  /** Sync at once, whatever pause is in progress. */
  syncNow(): Promise<SyncResult>
  stop(): void
}

export function createSyncScheduler(
  engine: SyncEngine,
  onResult: (result: SyncResult) => void = () => undefined,
  onStart: () => void = () => undefined,
): SyncScheduler {
  let debounce: ReturnType<typeof setTimeout> | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let current: Promise<SyncResult> | undefined
  let changedMeanwhile = false
  let stopped = false

  function clearTimers(): void {
    clearTimeout(debounce)
    clearTimeout(retry)
    debounce = retry = undefined
  }

  /** Whoever asks while a round is running gets that round, counted once. */
  function run(): Promise<SyncResult> {
    current ??= round().finally(() => {
      current = undefined
    })
    return current
  }

  async function round(): Promise<SyncResult> {
    clearTimers()
    onStart()
    const result = await engine.syncOnce()
    if (stopped) return result
    onResult(result)
    // Signing in again, or choosing an account, starts a new scheduler.
    if (result.status === 'signed-out' || result.status === 'other-account') {
      stop()
    } else if (result.status === 'ok') {
      failures = 0
      if (changedMeanwhile) later()
    } else {
      failures += 1
      clearTimeout(retry)
      retry = setTimeout(
        () => void run(),
        Math.min(FIRST_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS),
      )
    }
    changedMeanwhile = false
    return result
  }

  function later(): void {
    clearTimeout(debounce)
    debounce = setTimeout(() => void run(), DEBOUNCE_MS)
  }

  function stop(): void {
    stopped = true
    clearTimers()
  }

  return {
    start() {
      if (!stopped) void run()
    },
    localChange() {
      // While retrying, the retry will pick the change up.
      if (stopped || retry !== undefined) return
      if (current !== undefined) changedMeanwhile = true
      else later()
    },
    online() {
      if (stopped) return
      failures = 0
      void run()
    },
    tick() {
      if (!stopped && retry === undefined) void run()
    },
    syncNow: run,
    stop,
  }
}
