import { paginate } from './paginate.ts'
import { parseBrowseQuery, toSearchParams, type BrowseQuery } from './query.ts'

const parse = (search: string) => parseBrowseQuery(new URLSearchParams(search))

describe('browse query in the URL', () => {
  it('is empty by default, and an empty query adds no parameters', () => {
    expect(parse('')).toEqual({ q: '', filters: {}, page: 1 })
    expect(toSearchParams({ q: '', filters: {}, page: 1 }).toString()).toBe('')
  })

  it('round-trips search, filters, page and the open word, including Thai', () => {
    const query: BrowseQuery = {
      q: 'น้ำตา',
      filters: { list: '5000', level: 'C1', pos: 'modal-verb', status: 'edited', deck: 'abc' },
      page: 3,
      word: '3000-tear-n',
    }
    expect(parseBrowseQuery(toSearchParams(query))).toEqual(query)
  })

  it('ignores values it does not know', () => {
    expect(parse('list=9000&level=Z9&pos=thing&status=nope&page=-2&word=')).toEqual({
      q: '',
      filters: {},
      page: 1,
    })
    expect(parse('page=1.5').page).toBe(1)
    expect(parse('page=abc').page).toBe(1)
  })
})

describe('paginate', () => {
  const items = Array.from({ length: 120 }, (_, i) => i)

  it('gives 50 per page', () => {
    expect(paginate(items, 1)).toMatchObject({ page: 1, pageCount: 3 })
    expect(paginate(items, 1).items).toHaveLength(50)
    expect(paginate(items, 3).items).toEqual(items.slice(100))
  })

  it('clamps a page that does not exist', () => {
    expect(paginate(items, 99).page).toBe(3)
    expect(paginate(items, 0).page).toBe(1)
    expect(paginate([], 4)).toEqual({ items: [], page: 1, pageCount: 1 })
  })
})
