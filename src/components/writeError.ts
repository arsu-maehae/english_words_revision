/**
 * Whether something the user asked for could not be saved. For actions with no
 * room of their own to report it (a delete button, a toggle): end the write with
 * `.catch(reportWriteError)`, so that it never fails in silence. Forms and
 * dialogs that stay open show their own message instead.
 */
import { useSyncExternalStore } from 'react'

let failed = false
const listeners = new Set<() => void>()

function set(next: boolean): void {
  failed = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function reportWriteError(): void {
  set(true)
}

export function clearWriteError(): void {
  set(false)
}

export function useWriteError(): boolean {
  return useSyncExternalStore(subscribe, () => failed)
}
