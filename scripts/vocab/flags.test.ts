// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { flagDuplicateNoNote, flagPossibleDuplicates, flagUnusualLevel } from './flags.ts'
import { entry } from './fixtures.ts'

describe('flagDuplicateNoNote', () => {
  it('flags every no-note row that shares word + pos within a list', () => {
    const result = flagDuplicateNoNote([
      entry({ word: 'ring', level: 'A2' }),
      entry({ word: 'ring', level: 'B1' }),
      entry({ word: 'single' }),
    ])
    expect(result.map((e) => e.flags)).toEqual([['duplicate-no-note'], ['duplicate-no-note'], []])
  })

  it('flags the no-note row when its sibling has a note (lie)', () => {
    const result = flagDuplicateNoNote([
      entry({ word: 'lie', posRaw: 'v.', pos: ['verb'], level: 'A1' }),
      entry({ word: 'lie', posRaw: 'v.', pos: ['verb'], level: 'B1', note: 'tell a lie' }),
    ])
    expect(result.map((e) => e.flags)).toEqual([['duplicate-no-note'], []])
  })

  it('leaves note-distinguished duplicates alone (bank)', () => {
    const result = flagDuplicateNoNote([
      entry({ word: 'bank', note: 'money' }),
      entry({ word: 'bank', note: 'river' }),
    ])
    expect(result.every((e) => e.flags.length === 0)).toBe(true)
  })

  it('does not compare across lists or across different parts of speech', () => {
    const result = flagDuplicateNoNote([
      entry({ word: 'fit', list: '3000' }),
      entry({ word: 'fit', list: '5000' }),
      entry({ word: 'fit', pos: ['verb'], posRaw: 'v.' }),
    ])
    expect(result.every((e) => e.flags.length === 0)).toBe(true)
  })
})

describe('flagPossibleDuplicates', () => {
  const article = { posRaw: 'indefinite article', pos: ['article' as const] }

  it('flags "a, an" and a separate "an" with the same pos', () => {
    const result = flagPossibleDuplicates([
      entry({ word: 'a, an', ...article }),
      entry({ word: 'an', ...article }),
      entry({ word: 'apple' }),
    ])
    expect(result.map((e) => e.flags)).toEqual([['possible-duplicate'], ['possible-duplicate'], []])
  })

  it('ignores comma words with no matching single row', () => {
    const result = flagPossibleDuplicates([entry({ word: 'a, an', ...article })])
    expect(result[0]?.flags).toEqual([])
  })
})

describe('flagUnusualLevel', () => {
  it('flags 5000-list entries below B2 and 3000-list entries at C1', () => {
    const result = flagUnusualLevel([
      entry({ list: '5000', level: 'B1' }),
      entry({ list: '5000', level: 'B2' }),
      entry({ list: '5000', level: 'C1' }),
      entry({ list: '3000', level: 'C1' }),
      entry({ list: '3000', level: 'A1' }),
    ])
    expect(result.map((e) => e.flags.length)).toEqual([1, 0, 0, 1, 0])
  })
})
