import { db, wordEditRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import type { TranslationEntry, WordEdit } from '../../types/translation.ts'
import { isRedundantEdit } from './redundantEdits.ts'

const SHIPPED: TranslationEntry = { thai: 'แมว', exampleEn: 'A cat.', verified: false }
const edit = (patch: Partial<WordEdit>): WordEdit => ({ wordId: 'cat', updatedAt: 1, ...patch })

describe('isRedundantEdit', () => {
  it.each([
    ['the same Thai', { thai: 'แมว' }],
    ['the same example', { exampleEn: 'A cat.' }],
    ['a removed example that never shipped', { exampleTh: '' }],
    ['the same verified', { verified: false }],
    ['every field equal', { thai: 'แมว', exampleEn: 'A cat.', exampleTh: '', verified: false }],
    ['no fields at all', {}],
  ])('drops an edit with %s', (_name, patch) => {
    expect(isRedundantEdit(edit(patch), SHIPPED)).toBe(true)
  })

  it.each([
    ['different Thai', { thai: 'เหมียว' }],
    ['a removed example', { exampleEn: '' }],
    ['a new Thai example', { exampleTh: 'แมว' }],
    ['a different verified', { verified: true }],
    ['one field of several different', { thai: 'แมว', verified: true }],
  ])('keeps an edit with %s', (_name, patch) => {
    expect(isRedundantEdit(edit(patch), SHIPPED)).toBe(false)
  })

  it('keeps work on a word that has no shipped translation', () => {
    expect(isRedundantEdit(edit({ thai: 'แมว' }), undefined)).toBe(false)
    expect(isRedundantEdit(edit({ exampleEn: 'x' }), undefined)).toBe(false)
    expect(isRedundantEdit(edit({}), undefined)).toBe(true)
  })
})

describe('wordEditRepo.removeRedundant', () => {
  beforeEach(resetDatabase)

  it('deletes only the redundant edits and says how many', async () => {
    await db.wordEdits.bulkPut([
      { wordId: 'same', thai: 'แมว', updatedAt: 1 },
      { wordId: 'changed', thai: 'เหมียว', updatedAt: 1 },
      { wordId: 'awaiting', thai: 'ก', updatedAt: 1 },
    ])
    const shipped = (wordId: string) => (wordId === 'awaiting' ? undefined : SHIPPED)
    expect(await wordEditRepo.removeRedundant(shipped)).toBe(1)
    expect((await db.wordEdits.toCollection().primaryKeys()).sort()).toEqual([
      'awaiting',
      'changed',
    ])
    expect(await wordEditRepo.removeRedundant(shipped)).toBe(0)
  })
})
