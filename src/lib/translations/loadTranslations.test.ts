import { loadTranslations, peekTranslations, resetTranslationsCache } from './loadTranslations.ts'

const map = { w1: { thai: 'ก', verified: false } }
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

beforeEach(resetTranslationsCache)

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
    const [a, b] = await Promise.all([loadTranslations({ fetchFn }), loadTranslations({ fetchFn })])
    const c = await loadTranslations({ fetchFn })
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
    await expect(loadTranslations({ fetchFn: http })).rejects.toThrow(
      /translations file \(HTTP 500\)/,
    )
    const bad = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(loadTranslations({ fetchFn: bad })).rejects.toThrow(/not valid JSON/)
    const shape = vi.fn().mockResolvedValue(ok({ w1: { thai: '' } }))
    await expect(loadTranslations({ fetchFn: shape })).rejects.toThrow(/"thai"/)
  })

  it('does not remember a failure: the next call retries', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(ok(map))
    await expect(loadTranslations({ fetchFn })).rejects.toThrow(/Could not download/)
    expect((await loadTranslations({ fetchFn })).getTranslation('w1')).toEqual(map.w1)
  })
})
