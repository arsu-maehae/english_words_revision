import { loadVocab, peekVocab, resetVocabCache } from './loadVocab.ts'
import { makeEntry } from './testFixtures.ts'
import { VocabLoadError } from './validateVocab.ts'

const entries = [makeEntry({ word: 'one' }), makeEntry({ word: 'two' })]
const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

beforeEach(resetVocabCache)

describe('loadVocab', () => {
  it('fetches, validates and indexes the vocabulary', async () => {
    const fetchFn = vi.fn().mockResolvedValue(okResponse(entries))
    const vocab = await loadVocab({ fetchFn, url: '/vocab.json', expectedCount: 2 })
    expect(fetchFn).toHaveBeenCalledWith('/vocab.json')
    expect(vocab.entries).toEqual(entries)
    expect(vocab.byId.get(entries[0]?.id ?? '')).toEqual(entries[0])
  })

  it('memoizes: concurrent and later calls share one fetch', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(okResponse(entries)))
    const options = { fetchFn, expectedCount: 2 }
    const [a, b] = await Promise.all([loadVocab(options), loadVocab(options)])
    const c = await loadVocab(options)
    expect(fetchFn).toHaveBeenCalledOnce()
    expect(b).toBe(a)
    expect(c).toBe(a)
  })

  it('peekVocab returns the vocabulary once loaded', async () => {
    expect(peekVocab()).toBeUndefined()
    const vocab = await loadVocab({
      fetchFn: vi.fn().mockResolvedValue(okResponse(entries)),
      expectedCount: 2,
    })
    expect(peekVocab()).toBe(vocab)
  })

  it('fails clearly on an HTTP error', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('', { status: 404 }))
    await expect(loadVocab({ fetchFn, expectedCount: 2 })).rejects.toThrow(/HTTP 404/)
  })

  it('fails clearly when the network is down', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(loadVocab({ fetchFn, expectedCount: 2 })).rejects.toThrow(/Could not download/)
  })

  it('fails clearly on invalid JSON', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }))
    await expect(loadVocab({ fetchFn, expectedCount: 2 })).rejects.toThrow(/not valid JSON/)
  })

  it('fails on a wrong count and on invalid entries', async () => {
    const wrongCount = vi.fn().mockResolvedValue(okResponse(entries))
    await expect(loadVocab({ fetchFn: wrongCount, expectedCount: 5 })).rejects.toThrow(
      /2 entries but 5/,
    )
    const invalid = vi.fn().mockResolvedValue(okResponse([{ id: 'x' }]))
    await expect(loadVocab({ fetchFn: invalid, expectedCount: 1 })).rejects.toThrow(VocabLoadError)
  })

  it('does not remember a failure: the next call retries', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(okResponse(entries))
    await expect(loadVocab({ fetchFn, expectedCount: 2 })).rejects.toThrow()
    const vocab = await loadVocab({ fetchFn, expectedCount: 2 })
    expect(vocab.entries).toHaveLength(2)
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })
})
