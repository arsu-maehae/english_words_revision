import { makeEntry } from '../vocab/testFixtures.ts'
import { buildSearchIndex, searchWords } from './search.ts'

const entry = (word: string, level: 'A1' | 'B2' = 'A1', suffix = 'n') =>
  makeEntry({ id: `3000-${word}-${suffix}`, word, level })

const WORDS = [
  entry('steam'),
  entry('tear', 'B2', 'n'),
  entry('Tear', 'A1', 'v'),
  entry('teach'),
  entry('tearful'),
  entry('team'),
]
const THAI: Record<string, string> = {
  '3000-team-n': 'ทีม, คณะ',
  '3000-teach-n': 'สอน',
  '3000-steam-n': 'ไอน้ำ',
}
const index = buildSearchIndex(WORDS)
const search = (query: string) => searchWords(index, query, (id) => THAI[id]).map((e) => e.id)

describe('searchWords', () => {
  it('returns everything alphabetically for an empty query', () => {
    expect(search('  ')).toEqual([
      '3000-steam-n',
      '3000-teach-n',
      '3000-team-n',
      '3000-Tear-v',
      '3000-tear-n',
      '3000-tearful-n',
    ])
  })

  it('ignores case', () => {
    expect(search('TEAR')).toEqual(['3000-Tear-v', '3000-tear-n', '3000-tearful-n'])
  })

  it('ranks headwords that start with the query above those that contain it', () => {
    expect(search('tea')).toEqual([
      '3000-teach-n',
      '3000-team-n',
      '3000-Tear-v',
      '3000-tear-n',
      '3000-tearful-n',
      '3000-steam-n', // only contains "tea"
    ])
  })

  it('matches Thai text anywhere in the meaning', () => {
    expect(search('น้ำ')).toEqual(['3000-steam-n'])
    expect(search('คณะ')).toEqual(['3000-team-n'])
  })

  it('finds nothing for a word that is not there', () => {
    expect(search('zzz')).toEqual([])
  })
})

describe('buildSearchIndex: entries with no level', () => {
  it('puts the same headword with no level after the levelled ones', () => {
    const levelled = makeEntry({ id: 'a-1', word: 'zork', level: 'C1', list: 'a' })
    const none = makeEntry({ id: 'b-1', word: 'zork', level: undefined, list: 'b' })
    const first = makeEntry({ id: 'c-1', word: 'zork', level: 'A1', list: 'c' })
    expect(buildSearchIndex([none, levelled, first]).map((item) => item.entry.id)).toEqual([
      'c-1',
      'a-1',
      'b-1',
    ])
  })
})
