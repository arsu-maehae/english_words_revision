import type { PackInfo } from '../packs/types.ts'
import { LISTS } from '../../types/vocab.ts'
import { listChoices, listName, meaningHints } from './listName.ts'

const PACK: PackInfo = { id: 'extra', list: 'extra', listLabel: 'Extra words', decks: [] }

describe('listName', () => {
  it('names the Oxford lists, and a pack list by its label', () => {
    expect(LISTS.map((list) => listName(list))).toEqual(['Oxford 3000', 'Oxford 5000'])
    expect(listName('extra', [PACK])).toBe('Extra words')
  })

  it('falls back to the id for a list whose pack is not loaded', () => {
    expect(listName('extra')).toBe('extra')
  })
})

describe('listChoices', () => {
  const entry = (list: string) => ({ list })

  it('offers only the lists the vocabulary has, Oxford first', () => {
    expect(listChoices({ entries: [entry('5000'), entry('3000')], packs: [] }, LISTS)).toEqual([
      { value: '3000', label: 'Oxford 3000' },
      { value: '5000', label: 'Oxford 5000' },
    ])
    expect(listChoices({ entries: [entry('3000'), entry('extra')], packs: [PACK] }, LISTS)).toEqual(
      [
        { value: '3000', label: 'Oxford 3000' },
        { value: 'extra', label: 'Extra words' },
      ],
    )
  })

  it('offers no pack list when the pack has no entries', () => {
    expect(listChoices({ entries: [entry('3000')], packs: [PACK] }, LISTS)).toHaveLength(1)
  })
})

describe('meaningHints', () => {
  it('gives the note and the sense, in that order, and skips what is missing', () => {
    expect(meaningHints({ note: 'river', sense: 'FIRST MEANING' })).toEqual([
      'river',
      'FIRST MEANING',
    ])
    expect(meaningHints({ sense: 'FIRST MEANING' })).toEqual(['FIRST MEANING'])
    expect(meaningHints({})).toEqual([])
  })
})
