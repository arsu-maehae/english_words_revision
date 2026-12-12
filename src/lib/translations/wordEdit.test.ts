import type { TranslationEntry } from '../../types/translation.ts'
import {
  buildEditsExport,
  buildWordEdit,
  formFromSources,
  validateEditForm,
  type EditForm,
} from './wordEdit.ts'

const SHIPPED: TranslationEntry = {
  thai: 'แมว',
  exampleEn: 'The cat sleeps.',
  exampleTh: 'แมวนอน',
  verified: false,
}
const form = (patch: Partial<EditForm> = {}): EditForm => ({
  ...formFromSources(SHIPPED, undefined),
  ...patch,
})
const EMPTY: EditForm = { thai: '', exampleEn: '', exampleTh: '', verified: false }

describe('formFromSources', () => {
  it('shows the shipped translation with the edit on top', () => {
    expect(formFromSources(SHIPPED, undefined)).toEqual(form())
    expect(
      formFromSources(SHIPPED, { wordId: 'c', thai: 'เหมียว', exampleEn: '', updatedAt: 1 }),
    ).toEqual(form({ thai: 'เหมียว', exampleEn: '' }))
    expect(formFromSources(undefined, undefined)).toEqual(EMPTY)
  })
})

describe('validateEditForm', () => {
  it('accepts the shipped translation', () => {
    expect(validateEditForm(form(), SHIPPED)).toEqual({})
  })

  it('requires Thai characters in the Thai fields', () => {
    expect(validateEditForm(form({ thai: 'cat' }), SHIPPED)).toEqual({ thai: 'noThaiCharacters' })
    expect(validateEditForm(form({ exampleTh: 'sleeping' }), SHIPPED)).toEqual({
      exampleTh: 'noThaiCharacters',
    })
    expect(validateEditForm(form({ exampleTh: '' }), SHIPPED)).toEqual({})
  })

  it('allows an English example of at most 15 words', () => {
    const words = (n: number) => Array(n).fill('cat').join(' ')
    expect(validateEditForm(form({ exampleEn: words(15) }), SHIPPED)).toEqual({})
    expect(validateEditForm(form({ exampleEn: words(16) }), SHIPPED)).toEqual({
      exampleEn: 'tooManyWords',
    })
  })

  it('will not blank the Thai of a translated word', () => {
    expect(validateEditForm(form({ thai: '  ' }), SHIPPED)).toEqual({ thai: 'thaiRequired' })
  })

  it('lets an untranslated word stay without Thai, but not be "verified" that way', () => {
    expect(validateEditForm({ ...EMPTY, exampleEn: 'A cat.' }, undefined)).toEqual({})
    expect(validateEditForm({ ...EMPTY, verified: true }, undefined)).toEqual({
      verified: 'verifiedNeedsThai',
    })
  })
})

describe('buildWordEdit', () => {
  const build = (patch: Partial<EditForm>) => buildWordEdit('cat', form(patch), SHIPPED, 7)

  it('keeps only what differs from the shipped translation', () => {
    expect(build({ thai: ' เหมียว ' })).toEqual({ wordId: 'cat', thai: 'เหมียว', updatedAt: 7 })
    expect(build({ verified: true })).toEqual({ wordId: 'cat', verified: true, updatedAt: 7 })
  })

  it('stores a cleared example as an empty string', () => {
    expect(build({ exampleEn: '' })).toEqual({ wordId: 'cat', exampleEn: '', updatedAt: 7 })
  })

  it('is nothing when the form matches what shipped', () => {
    expect(build({})).toBeUndefined()
    expect(buildWordEdit('x', EMPTY, undefined, 1)).toBeUndefined()
  })

  it('records a translation for an untranslated word', () => {
    expect(buildWordEdit('x', { ...EMPTY, thai: 'ก' }, undefined, 1)).toEqual({
      wordId: 'x',
      thai: 'ก',
      updatedAt: 1,
    })
  })
})

describe('buildEditsExport', () => {
  const vocab = {
    byId: new Map([
      ['a', 1],
      ['b', 1],
      ['c', 1],
    ]),
  }

  it('exports the fields, without timestamps, for words in the vocabulary only', () => {
    const file = buildEditsExport(
      [
        { wordId: 'b', verified: true, updatedAt: 2 },
        { wordId: 'gone', thai: 'ก', updatedAt: 3 },
        { wordId: 'a', thai: 'ก', exampleEn: '', updatedAt: 1 },
        { wordId: 'c', updatedAt: 1 },
      ],
      vocab,
      new Date('2026-03-01T09:00:00.000Z'),
    )
    expect(file).toEqual({
      exportedAt: '2026-03-01T09:00:00.000Z',
      edits: { a: { thai: 'ก', exampleEn: '' }, b: { verified: true } },
    })
    expect(Object.keys(file.edits)).toEqual(['a', 'b'])
  })
})
