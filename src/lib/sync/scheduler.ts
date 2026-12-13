/**
 * When to sync. Phase 9B wires these to the app:
 *
 * - `start()` on app start, once signed in;
 * - `localChange()` when the outbox grows (debounced);
 * - `online()` on the browser's `online` event;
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
  /** Sync at once, whatever pause is in progress. */
  syncNow(): Promise<SyncResult>
  stop(): void
}

export function createSyncScheduler(
  engine: SyncEngine,
  onResult: (result: SyncResult) => void = () => undefined,
): SyncScheduler {
  let debounce: ReturnType<typeof setTimeout> | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let failures = 0
  let running = false
  let changedMeanwhile = false
  let stopped = false

  function clearTimers(): void {
    clearTimeout(debounce)
    clearTimeout(retry)
    debounce = retry = undefined
  }

  async function run(): Promise<SyncResult> {
    clearTimers()
    running = true
    const result = await engine.syncOnce()
    running = false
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
      if (running) changedMeanwhile = true
      else later()
    },
    online() {
      if (stopped) return
      failures = 0
      void run()
    },
    syncNow: run,
    stop,
  }
}
