import { loadLocalPacks, localPackUrls, resetPacksCache, sortPackPaths } from './loadPacks.ts'
import { fakeFetch, makePack } from './testFixtures.ts'

beforeEach(resetPacksCache)

describe('loadLocalPacks', () => {
  it('loads each pack, in the order of the urls', async () => {
    const fetchFn = fakeFetch({ '/a.json': makePack('aaa'), '/b.json': makePack('bbb') })
    const { packs, failed } = await loadLocalPacks({ urls: ['/a.json', '/b.json'], fetchFn })
    expect(packs.map((pack) => pack.id)).toEqual(['aaa', 'bbb'])
    expect(failed).toEqual([])
  })

  it('leaves out a pack that cannot be downloaded or is invalid, and keeps the others', async () => {
    const fetchFn = fakeFetch({
      '/ok.json': makePack('fine'),
      '/broken.json': { ...makePack('broken'), format: 99 },
    })
    const { packs, failed } = await loadLocalPacks({
      urls: ['/gone.json', '/broken.json', '/ok.json'],
      fetchFn,
    })
    expect(packs.map((pack) => pack.id)).toEqual(['fine'])
    expect(failed.map((item) => item.url)).toEqual(['/gone.json', '/broken.json'])
    expect(failed[0]?.reason).toMatch(/Could not download/)
    expect(failed[1]?.reason).toMatch(/format 99/)
  })

  it('leaves out a second pack with the same id', async () => {
    const fetchFn = fakeFetch({ '/a.json': makePack('same'), '/b.json': makePack('same') })
    const { packs, failed } = await loadLocalPacks({ urls: ['/a.json', '/b.json'], fetchFn })
    expect(packs).toHaveLength(1)
    expect(failed[0]?.reason).toMatch(/second pack/)
  })

  it('has nothing to load when no pack was built into the app', async () => {
    // True in CI and in any checkout without data/local/. Where a pack is built, only its count differs.
    expect(Array.isArray(localPackUrls)).toBe(true)
    const none = await loadLocalPacks({ urls: [] })
    expect(none).toEqual({ packs: [], failed: [] })
  })
})

describe('sortPackPaths', () => {
  it('orders by pack id, so a pack comes before the packs whose id starts with its own', () => {
    const paths = [
      '../../data/local/ielts-reading/pack.json',
      '../../data/local/zzz/pack.json',
      '../../data/local/ielts/pack.json',
      '../../data/local/aaa/pack.json',
    ]
    expect(sortPackPaths(paths).map((path) => path.split('/').at(-2))).toEqual([
      'aaa',
      'ielts',
      'ielts-reading',
      'zzz',
    ])
    // Plain sorting of the paths would not.
    expect([...paths].sort().map((path) => path.split('/').at(-2))[1]).toBe('ielts-reading')
  })

  it('does not change the list it is given', () => {
    const paths = ['b/x/pack.json', 'a/x/pack.json']
    sortPackPaths(paths)
    expect(paths).toEqual(['b/x/pack.json', 'a/x/pack.json'])
  })
})
