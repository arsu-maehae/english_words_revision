import { db } from './db.ts'
import * as settingsRepo from './settingsRepo.ts'
import { resetDatabase } from './test-utils.ts'

beforeEach(resetDatabase)

const DEFAULTS = {
  newCardsPerDay: 20,
  maxReviewsPerDay: 200,
  desiredRetention: 0.9,
  directions: ['en-th'],
  uiLanguage: 'en',
  theme: 'system',
}

describe('settingsRepo', () => {
  it('returns the defaults when nothing is stored', async () => {
    expect(await settingsRepo.get()).toEqual(DEFAULTS)
    expect(await db.settings.count()).toBe(0)
  })

  it('ensure() creates the row once, with defaults, and does not overwrite', async () => {
    await settingsRepo.ensure()
    expect(await db.settings.toArray()).toEqual([{ key: 'app', ...DEFAULTS }])
    await settingsRepo.update({ newCardsPerDay: 5 })
    await settingsRepo.ensure()
    expect((await settingsRepo.get()).newCardsPerDay).toBe(5)
    expect(await db.settings.count()).toBe(1)
  })

  it('update() changes only the given fields and returns the result', async () => {
    const next = await settingsRepo.update({ theme: 'dark', directions: ['en-th', 'th-en'] })
    expect(next).toEqual({ ...DEFAULTS, theme: 'dark', directions: ['en-th', 'th-en'] })
    expect(await settingsRepo.get()).toEqual(next)
    expect(await db.settings.count()).toBe(1)
  })

  it('merges defaults for fields missing from an older stored row', async () => {
    await db.settings.put({ key: 'app', newCardsPerDay: 7 })
    expect(await settingsRepo.get()).toEqual({ ...DEFAULTS, newCardsPerDay: 7 })
  })

  it('does not share the default directions array between calls', async () => {
    const a = await settingsRepo.get()
    a.directions.push('th-en')
    expect((await settingsRepo.get()).directions).toEqual(['en-th'])
  })
})
