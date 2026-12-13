/**
 * One sync at a time, and nothing that empties or unlinks the device while one
 * is under way. Across tabs where the browser can (not on plain HTTP).
 */
const NAME = 'vocab-srs-sync'

let last: Promise<unknown> = Promise.resolve()

export function withSyncLock<T>(work: () => Promise<T>): Promise<T> {
  const run = (): Promise<T> =>
    'locks' in navigator ? navigator.locks.request(NAME, work) : work()
  const next = last.then(run, run)
  last = next.catch(() => undefined)
  return next
}
