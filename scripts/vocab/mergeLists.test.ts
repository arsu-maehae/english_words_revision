// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { entry } from './fixtures.ts'
import { mergeLists } from './mergeLists.ts'

describe('mergeLists', () => {
  it('keeps the 3000 entry and drops the 5000 entry for the same word + pos', () => {
    const autumn3000 = entry({ word: 'autumn', list: '3000', level: 'A1' })
    const autumn5000 = entry({ word: 'autumn', list: '5000', level: 'C1' })
    const { kept, dropped } = mergeLists([autumn3000, autumn5000])
    expect(kept).toEqual([autumn3000])
    expect(dropped).toEqual([
      { entry: autumn5000, reason: 'cross-list-overlap', keptInstead: [autumn3000] },
    ])
  })

  it('keeps 5000 entries whose pos differs from the 3000 entry', () => {
    const { kept, dropped } = mergeLists([
      entry({ word: 'fine', list: '3000', pos: ['adjective'], posRaw: 'adj.' }),
      entry({ word: 'fine', list: '5000', pos: ['noun'], posRaw: 'n.' }),
    ])
    expect(kept).toHaveLength(2)
    expect(dropped).toHaveLength(0)
  })

  it('treats the pos set, not its order, as the pos', () => {
    const { dropped } = mergeLists([
      entry({ word: 'x', list: '3000', pos: ['adjective', 'adverb'], posRaw: 'adj./adv.' }),
      entry({ word: 'x', list: '5000', pos: ['adverb', 'adjective'], posRaw: 'adv./adj.' }),
    ])
    expect(dropped).toHaveLength(1)
  })

  it('keeps note-distinguished 3000 duplicates and drops the matching 5000 entry', () => {
    const { kept, dropped } = mergeLists([
      entry({ word: 'bank', note: 'money' }),
      entry({ word: 'bank', note: 'river' }),
      entry({ word: 'bank', list: '5000' }),
    ])
    expect(kept).toHaveLength(2)
    expect(dropped[0]?.keptInstead).toHaveLength(2)
  })

  it('never drops entries within the 3000 list', () => {
    const { kept } = mergeLists([entry({ word: 'tear' }), entry({ word: 'tear' })])
    expect(kept).toHaveLength(2)
  })
})
