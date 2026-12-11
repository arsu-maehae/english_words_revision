import { db } from './db.ts'
import { initDatabase, requestPersistentStorage } from './init.ts'
import * as settingsRepo from './settingsRepo.ts'
import { resetDatabase } from './test-utils.ts'

beforeEach(resetDatabase)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('requestPersistentStorage', () => {
  it('asks the browser to persist and returns its answer', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persist } })
    expect(await requestPersistentStorage()).toBe(true)
    expect(persist).toHaveBeenCalledOnce()
  })

  it('returns false when storage.persist is unsupported', async () => {
    vi.stubGlobal('navigator', {})
    expect(await requestPersistentStorage()).toBe(false)
    vi.stubGlobal('navigator', { storage: {} })
    expect(await requestPersistentStorage()).toBe(false)
  })

  it('swallows errors', async () => {
    vi.stubGlobal('navigator', { storage: { persist: vi.fn().mockRejectedValue(new Error('no')) } })
    expect(await requestPersistentStorage()).toBe(false)
  })
})

describe('initDatabase', () => {
  it('creates the settings row on first launch and requests persistence', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persist } })
    expect(await db.settings.count()).toBe(0)
    await initDatabase()
    expect(await db.settings.count()).toBe(1)
    expect(await settingsRepo.get()).toMatchObject({ newCardsPerDay: 20 })
    expect(persist).toHaveBeenCalled()
  })

  it('keeps existing settings on later launches', async () => {
    await settingsRepo.update({ newCardsPerDay: 3 })
    await initDatabase()
    await initDatabase()
    expect((await settingsRepo.get()).newCardsPerDay).toBe(3)
  })

  it('rejects when the database cannot be opened', async () => {
    vi.spyOn(db, 'open').mockRejectedValue(new Error('IndexedDB is unavailable'))
    await expect(initDatabase()).rejects.toThrow('IndexedDB is unavailable')
  })
})
