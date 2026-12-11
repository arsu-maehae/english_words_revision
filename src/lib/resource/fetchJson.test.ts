import { fetchJson, ResourceLoadError } from './fetchJson.ts'

describe('fetchJson', () => {
  it('returns the parsed JSON and passes the url to fetch', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{"a":1}'))
    expect(await fetchJson('/x.json', 'thing', fetchFn)).toEqual({ a: 1 })
    expect(fetchFn).toHaveBeenCalledWith('/x.json')
  })

  it.each([
    [
      'a network error',
      () => Promise.reject(new TypeError('down')),
      /Could not download the thing$/,
    ],
    [
      'an HTTP error',
      () => Promise.resolve(new Response('', { status: 404 })),
      /thing \(HTTP 404\)/,
    ],
    ['invalid JSON', () => Promise.resolve(new Response('nope')), /The thing is not valid JSON/],
  ])('throws a ResourceLoadError for %s', async (_name, respond, message) => {
    const fetchFn = vi.fn().mockImplementation(respond)
    await expect(fetchJson('/x', 'thing', fetchFn)).rejects.toThrow(message)
    await expect(fetchJson('/x', 'thing', fetchFn)).rejects.toThrow(ResourceLoadError)
  })
})
