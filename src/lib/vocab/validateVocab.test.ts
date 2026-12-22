import { makeEntry } from './testFixtures.ts'
import { validateVocab, VocabLoadError } from './validateVocab.ts'

const valid = () => [makeEntry({ word: 'a1' }), makeEntry({ word: 'b1', note: 'sense' })]

describe('validateVocab', () => {
  it('accepts a valid array and indexes it by id', () => {
    const entries = valid()
    const result = validateVocab(entries, 2)
    expect(result.entries).toBe(entries)
    expect(result.byId.size).toBe(2)
    expect(result.byId.get(entries[1]?.id ?? '')).toBe(entries[1])
  })

  it.each([
    ['an object', {}],
    ['null', null],
    ['a string', 'nope'],
  ])('rejects %s', (_name, json) => {
    expect(() => validateVocab(json, 0)).toThrow(/not an array/)
  })

  it('rejects the wrong number of entries, naming both counts', () => {
    expect(() => validateVocab(valid(), 3)).toThrow(/2 entries but 3 were expected/)
  })

  const bad: [string, (entry: Record<string, unknown>) => void, RegExp][] = [
    ['missing id', (e) => delete e.id, /"id"/],
    ['empty word', (e) => (e.word = ''), /"word"/],
    ['empty pos list', (e) => (e.pos = []), /"pos"/],
    ['unknown pos', (e) => (e.pos = ['noun', 'thing']), /"pos"/],
    ['missing posRaw', (e) => delete e.posRaw, /"posRaw"/],
    ['bad level', (e) => (e.level = 'D1'), /"level"/],
    ['empty list', (e) => (e.list = ''), /"list"/],
    ['list that is not a string', (e) => (e.list = 4000), /"list"/],
    ['non-string sense', (e) => (e.sense = 5), /"sense"/],
    ['non-string note', (e) => (e.note = 5), /"note"/],
    ['empty review note', (e) => (e.reviewNote = ''), /"reviewNote"/],
    ['non-string review note', (e) => (e.reviewNote = 5), /"reviewNote"/],
    ['an empty level', (e) => (e.level = ''), /"level"/],
    ['flags not an array', (e) => (e.flags = 'x'), /"flags"/],
    ['non-string flag', (e) => (e.flags = [1]), /"flags"/],
  ]
  it.each(bad)('rejects an entry with %s, naming its index', (_name, mutate, message) => {
    const entries: Record<string, unknown>[] = valid().map((e) => ({ ...e }))
    mutate(entries[1] ?? {})
    expect(() => validateVocab(entries, 2)).toThrow(message)
    expect(() => validateVocab(entries, 2)).toThrow(/entry 1 /)
  })

  it('accepts an entry with no level, and a review note, as a pack may have', () => {
    const entry: Record<string, unknown> = { ...makeEntry({ id: 'extra-0001', list: 'extra' }) }
    delete entry.level
    entry.reviewNote = 'plural of something'
    const loaded = validateVocab([entry], 1)
    expect(loaded.byId.get('extra-0001')).not.toHaveProperty('level')
    expect(loaded.byId.get('extra-0001')?.reviewNote).toBe('plural of something')
  })

  it('accepts the entry of a local pack: its own list, a sense, and the phrase part of speech', () => {
    const entry = makeEntry({
      id: 'extra-0404',
      word: 'zigzag past sth',
      pos: ['phrase'],
      posRaw: '',
      level: 'C1',
      list: 'extra',
      sense: 'SAMPLE SENSE',
    })
    expect(validateVocab([entry], 1).byId.get('extra-0404')?.sense).toBe('SAMPLE SENSE')
  })

  it('rejects an entry that is not an object', () => {
    expect(() => validateVocab([1], 1)).toThrow(/entry 0 is not an object/)
  })

  it('rejects duplicate ids', () => {
    const [first] = valid()
    expect(() => validateVocab([first, first], 2)).toThrow(/Duplicate vocabulary id/)
  })

  it('throws VocabLoadError', () => {
    expect(() => validateVocab(null, 0)).toThrow(VocabLoadError)
  })
})
