// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { entry } from './fixtures.ts'
import { assignIds, makeId, slug } from './makeId.ts'

describe('slug', () => {
  it('lowercases, drops accents and collapses punctuation', () => {
    expect(slug('résumé')).toBe('resume')
    expect(slug('det./pron.')).toBe('det-pron')
    expect(slug('a, an')).toBe('a-an')
    expect(slug("o'clock")).toBe('o-clock')
  })

  it('throws when nothing is left', () => {
    expect(() => slug('™')).toThrow()
  })
})

describe('makeId', () => {
  it('builds list-word-pos', () => {
    expect(makeId(entry({ word: 'abandon', posRaw: 'v.' }))).toBe('3000-abandon-v')
  })

  it('appends the note when there is one', () => {
    expect(makeId(entry({ word: 'bank', posRaw: 'n.', note: 'money' }))).toBe('3000-bank-n-money')
    expect(makeId(entry({ word: 'light', note: 'from the sun/a lamp' }))).toBe(
      '3000-light-n-from-the-sun-a-lamp',
    )
  })

  it('uses the raw pos text, so combined values stay distinct', () => {
    expect(makeId(entry({ word: 'second', posRaw: 'det./number' }))).toBe('3000-second-det-number')
  })
})

describe('assignIds', () => {
  it('appends -2, -3 to collisions in input order and flags every colliding entry', () => {
    const result = assignIds([
      entry({ word: 'tear', level: 'B2' }),
      entry({ word: 'tear', level: 'B2' }),
      entry({ word: 'tear', level: 'B2' }),
      entry({ word: 'other' }),
    ])
    expect(result.map((e) => e.id)).toEqual([
      '3000-tear-n',
      '3000-tear-n-2',
      '3000-tear-n-3',
      '3000-other-n',
    ])
    expect(result.map((e) => e.flags)).toEqual([
      ['duplicate-no-note'],
      ['duplicate-no-note'],
      ['duplicate-no-note'],
      [],
    ])
  })

  it('does not collide entries distinguished by a note', () => {
    const result = assignIds([
      entry({ word: 'bank', note: 'money' }),
      entry({ word: 'bank', note: 'river' }),
    ])
    expect(result.map((e) => e.id)).toEqual(['3000-bank-n-money', '3000-bank-n-river'])
    expect(result.every((e) => e.flags.length === 0)).toBe(true)
  })

  it('keeps the same word in different lists apart', () => {
    const result = assignIds([entry({ list: '3000' }), entry({ list: '5000' })])
    expect(result.map((e) => e.id)).toEqual(['3000-word-n', '5000-word-n'])
  })
})
