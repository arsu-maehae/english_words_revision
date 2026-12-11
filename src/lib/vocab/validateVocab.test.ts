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
    ['bad list', (e) => (e.list = '4000'), /"list"/],
    ['non-string note', (e) => (e.note = 5), /"note"/],
    ['flags not an array', (e) => (e.flags = 'x'), /"flags"/],
    ['non-string flag', (e) => (e.flags = [1]), /"flags"/],
  ]
  it.each(bad)('rejects an entry with %s, naming its index', (_name, mutate, message) => {
    const entries: Record<string, unknown>[] = valid().map((e) => ({ ...e }))
    mutate(entries[1] ?? {})
    expect(() => validateVocab(entries, 2)).toThrow(message)
    expect(() => validateVocab(entries, 2)).toThrow(/entry 1 /)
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
