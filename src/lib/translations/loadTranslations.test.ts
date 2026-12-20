import { resetPacksCache } from '../packs/loadPacks.ts'
import { fakeFetch, makePack } from '../packs/testFixtures.ts'
import { loadTranslations, peekTranslations, resetTranslationsCache } from './loadTranslations.ts'

const map = { w1: { thai: 'ก', verified: false } }
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

beforeEach(() => {
  resetTranslationsCache()
  resetPacksCache()
})

describe('loadTranslations', () => {
  it('fetches, validates and wraps the translations', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok(map))
    const loaded = await loadTranslations({ fetchFn, url: '/t.json' })
    expect(fetchFn).toHaveBeenCalledWith('/t.json')
    expect(loaded.getTranslation('w1')).toEqual(map.w1)
    expect(loaded.getTranslation('w2')).toBeUndefined()
  })

  it('memoizes: later and concurrent calls share one fetch', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(ok(map)))
    const [a, b] = await Promise.all([
      loadTranslations({ packUrls: [], fetchFn }),
      loadTranslations({ packUrls: [], fetchFn }),
    ])
    const c = await loadTranslations({ packUrls: [], fetchFn })
    expect(fetchFn).toHaveBeenCalledOnce()
    expect(b).toBe(a)
    expect(c).toBe(a)
    expect(peekTranslations()).toBe(a)
  })

  it('works with an empty file', async () => {
    const loaded = await loadTranslations({ fetchFn: vi.fn().mockResolvedValue(ok({})) })
    expect(loaded.getTranslation('anything')).toBeUndefined()
  })

  it('fails clearly on HTTP errors, bad JSON and invalid shapes', async () => {
    const http = vi.fn().mockResolvedValue(new Response('', { status: 500 }))
    await expect(loadTranslations({ packUrls: [], fetchFn: http })).rejects.toThrow(
      /translations file \(HTTP 500\)/,
    )
    const bad = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(loadTranslations({ packUrls: [], fetchFn: bad })).rejects.toThrow(/not valid JSON/)
    const shape = vi.fn().mockResolvedValue(ok({ w1: { thai: '' } }))
    await expect(loadTranslations({ packUrls: [], fetchFn: shape })).rejects.toThrow(/"thai"/)
  })

  it('does not remember a failure: the next call retries', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(ok(map))
    await expect(loadTranslations({ packUrls: [], fetchFn })).rejects.toThrow(/Could not download/)
    expect((await loadTranslations({ packUrls: [], fetchFn })).getTranslation('w1')).toEqual(map.w1)
  })
})

describe('loadTranslations with local data packs', () => {
  const run = (files: Record<string, unknown>, packUrls: string[]) =>
    loadTranslations({ fetchFn: fakeFetch({ '/t.json': map, ...files }), url: '/t.json', packUrls })

  it('adds the Thai of each pack to the app’s own', async () => {
    const loaded = await run({ '/aaa.json': makePack('aaa', 2) }, ['/aaa.json'])
    expect(loaded.getTranslation('w1')).toEqual(map.w1)
    expect(loaded.getTranslation('aaa-0002')).toEqual({ thai: 'คำ', verified: false })
    expect(Object.keys(loaded.map)).toHaveLength(3)
  })

  it('is exactly the app’s own with no pack, or a broken one', async () => {
    expect((await run({}, [])).map).toEqual(map)
    resetTranslationsCache()
    expect((await run({ '/bad.json': { format: 7 } }, ['/bad.json', '/gone.json'])).map).toEqual(
      map,
    )
  })

  it('never replaces the app’s own Thai for a word', async () => {
    const pack = makePack('aaa', 1)
    const sneaky = {
      ...pack,
      translations: { ...pack.translations, w1: { thai: 'ทับ', verified: true } },
    }
    const loaded = await run({ '/aaa.json': sneaky }, ['/aaa.json'])
    expect(loaded.getTranslation('w1')).toEqual(map.w1)
  })
})
