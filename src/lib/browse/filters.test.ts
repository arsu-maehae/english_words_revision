import { makeEntry } from '../vocab/testFixtures.ts'
import { matchesFilters, type BrowseFilters, type FilterContext } from './filters.ts'

const cat = makeEntry({ id: 'cat', word: 'cat', list: '3000', level: 'A1', pos: ['noun'] })
const run = makeEntry({ id: 'run', word: 'run', list: '5000', level: 'C1', pos: ['noun', 'verb'] })
const bare = makeEntry({ id: 'bare', word: 'bare', list: '3000', level: 'B2', pos: ['adjective'] })
const context: FilterContext = {
  display: new Map([
    ['cat', { thai: 'แมว', verified: true, edited: false }],
    ['run', { thai: 'วิ่ง', verified: false, edited: true }],
  ]),
  edited: new Set(['run', 'bare']),
  ignored: new Set(['cat']),
  deckWords: new Set(['bare']),
}
const matching = (filters: BrowseFilters, ctx = context) =>
  [cat, run, bare].filter((e) => matchesFilters(e, filters, ctx)).map((e) => e.id)

describe('matchesFilters', () => {
  it('matches everything with no filters', () => {
    expect(matching({})).toEqual(['cat', 'run', 'bare'])
  })

  it('filters by list, level and part of speech', () => {
    expect(matching({ list: '5000' })).toEqual(['run'])
    expect(matching({ level: 'B2' })).toEqual(['bare'])
    expect(matching({ pos: 'noun' })).toEqual(['cat', 'run'])
    expect(matching({ pos: 'verb' })).toEqual(['run'])
  })

  it.each([
    ['translated', ['cat', 'run']],
    ['awaiting', ['bare']],
    ['verified', ['cat']],
    ['edited', ['run', 'bare']],
    ['ignored', ['cat']],
  ] as const)('filters by status %s', (status, expected) => {
    expect(matching({ status })).toEqual(expected)
  })

  it('filters by deck membership; an unknown deck matches nothing', () => {
    expect(matching({ deck: 'mine' })).toEqual(['bare'])
    expect(matching({ deck: 'gone' }, { ...context, deckWords: undefined })).toEqual([])
  })

  it('combines filters', () => {
    expect(matching({ list: '3000', status: 'translated' })).toEqual(['cat'])
    expect(matching({ list: '3000', pos: 'verb' })).toEqual([])
  })
})
