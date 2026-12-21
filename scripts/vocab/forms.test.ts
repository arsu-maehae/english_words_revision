// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { formsOf, spokenText, variantsOf } from './forms.ts'

describe('variantsOf', () => {
  it('splits "A or B" when both sides start with the same word, and ";"', () => {
    expect(variantsOf('zig off sth or zig sth off')).toEqual(['zig off sth', 'zig sth off'])
    expect(variantsOf('zig off (sth) or zig (sth) off')).toEqual(['zig off (sth)', 'zig (sth) off'])
    expect(variantsOf('zig your zag; get your zag back')).toEqual([
      'zig your zag',
      'get your zag back',
    ])
  })

  it('leaves an "or" that belongs to the phrase', () => {
    expect(variantsOf('zig or zag')).toEqual(['zig or zag'])
  })
})

describe('spokenText', () => {
  it.each([
    ['zig off sth', 'zig off something'],
    ['zag into sb', 'zag into somebody'],
    ["zig sb's zag", "zig somebody's zag"],
    ['have zig against sb/sth', 'have zig against somebody'],
    ['zig to sth/doing sth', 'zig to something'],
    ['zig (sth) up', 'zig something up'],
    ['(be) zagged in/on, etc.', 'be zagged in'],
    ['the red/blue/green, etc. zag', 'the red zag'],
    ['I/he, etc. zag', 'I zag'],
    ['how/why on zag?', 'how on zag?'],
    ['zig among/between sb', 'zig among somebody'],
  ])('reads "%s" as "%s"', (written, spoken) => {
    expect(spokenText(written)).toBe(spoken)
  })
})

describe('formsOf', () => {
  it('shows the first variant, lists the others, and reads the first', () => {
    expect(formsOf('zig off sth or zig sth off')).toEqual({
      display: 'zig off sth',
      also: ['zig sth off'],
      speech: 'zig off something',
    })
  })

  it('keeps a plain word as it is', () => {
    expect(formsOf('zigzag')).toEqual({ display: 'zigzag', also: [], speech: 'zigzag' })
  })
})
