import type { SyncResult, SyncStatus } from './engine.ts'
import { createSyncScheduler, DEBOUNCE_MS, FIRST_RETRY_MS, MAX_RETRY_MS } from './scheduler.ts'

function setup(statuses: SyncStatus[] = []) {
  const syncOnce = vi.fn(() =>
    Promise.resolve({ status: statuses.shift() ?? 'ok', pulled: 0, pushed: 0 }),
  )
  const seen: SyncStatus[] = []
  const scheduler = createSyncScheduler({ syncOnce }, (result) => seen.push(result.status))
  return { syncOnce, scheduler, seen }
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('syncs at once on start, and reports the result', async () => {
  const { syncOnce, scheduler, seen } = setup()
  scheduler.start()
  await wait(0)
  expect(syncOnce).toHaveBeenCalledTimes(1)
  expect(seen).toEqual(['ok'])
  await wait(MAX_RETRY_MS * 3)
  expect(syncOnce).toHaveBeenCalledTimes(1)
})

it('waits for local changes to stop before syncing', async () => {
  const { syncOnce, scheduler } = setup()
  scheduler.localChange()
  await wait(DEBOUNCE_MS - 1)
  scheduler.localChange()
  await wait(DEBOUNCE_MS - 1)
  expect(syncOnce).not.toHaveBeenCalled()
  await wait(1)
  expect(syncOnce).toHaveBeenCalledTimes(1)
})

it('retries with growing pauses up to a limit, never in a tight loop', async () => {
  const { syncOnce, scheduler } = setup(Array<SyncStatus>(20).fill('offline'))
  scheduler.start()
  await wait(0)
  for (let failures = 1; failures <= 8; failures++) {
    const pause = Math.min(FIRST_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS)
    await wait(pause - 1)
    expect(syncOnce).toHaveBeenCalledTimes(failures)
    await wait(1)
    expect(syncOnce).toHaveBeenCalledTimes(failures + 1)
  }
})

it('leaves a local change to the retry while one is waiting', async () => {
  const { syncOnce, scheduler } = setup(['offline'])
  scheduler.start()
  await wait(0)
  scheduler.localChange()
  await wait(DEBOUNCE_MS)
  expect(syncOnce).toHaveBeenCalledTimes(1)
  await wait(FIRST_RETRY_MS)
  expect(syncOnce).toHaveBeenCalledTimes(2)
})

it('tries at once when the browser comes back online, or when asked', async () => {
  const { syncOnce, scheduler } = setup(['offline', 'offline', 'offline'])
  scheduler.start()
  await wait(0)
  scheduler.online()
  await wait(0)
  expect(syncOnce).toHaveBeenCalledTimes(2)
  await expect(scheduler.syncNow()).resolves.toMatchObject({ status: 'offline' })
  expect(syncOnce).toHaveBeenCalledTimes(3)
})

it.each(['signed-out', 'other-account'] as const)('stops for good when %s', async (status) => {
  const { syncOnce, scheduler, seen } = setup([status])
  scheduler.start()
  await wait(0)
  scheduler.localChange()
  scheduler.online()
  scheduler.start()
  await wait(MAX_RETRY_MS)
  expect(syncOnce).toHaveBeenCalledTimes(1)
  expect(seen).toEqual([status])
})

it('syncs again for a change made while a round was running', async () => {
  const { syncOnce, scheduler } = setup()
  scheduler.start()
  scheduler.localChange()
  await wait(DEBOUNCE_MS)
  expect(syncOnce).toHaveBeenCalledTimes(2)
})

it('does nothing after stop', async () => {
  const { syncOnce, scheduler } = setup()
  scheduler.localChange()
  scheduler.stop()
  await wait(DEBOUNCE_MS)
  expect(syncOnce).not.toHaveBeenCalled()
})

it('leaves a pause alone on the periodic nudge', async () => {
  const { syncOnce, scheduler } = setup(['offline'])
  scheduler.tick()
  await wait(0)
  scheduler.tick()
  await wait(0)
  expect(syncOnce).toHaveBeenCalledTimes(1)
  await wait(FIRST_RETRY_MS)
  expect(syncOnce).toHaveBeenCalledTimes(2)
  scheduler.tick()
  await wait(0)
  expect(syncOnce).toHaveBeenCalledTimes(3)
})

it('never has two rounds at once, and counts a failed one once', async () => {
  const seen: SyncStatus[] = []
  const started = vi.fn()
  let finish: (status: SyncStatus) => void = () => undefined
  const syncOnce = vi.fn(
    () =>
      new Promise<SyncResult>((done) => {
        finish = (status) => {
          done({ status, pulled: 0, pushed: 0 })
        }
      }),
  )
  const scheduler = createSyncScheduler({ syncOnce }, (result) => seen.push(result.status), started)
  scheduler.start()
  const asked = scheduler.syncNow()
  scheduler.online()
  finish('offline')
  await expect(asked).resolves.toMatchObject({ status: 'offline' })
  expect(syncOnce).toHaveBeenCalledTimes(1)
  expect(started).toHaveBeenCalledTimes(1)
  expect(seen).toEqual(['offline'])
  await wait(FIRST_RETRY_MS)
  expect(syncOnce).toHaveBeenCalledTimes(2)
})
