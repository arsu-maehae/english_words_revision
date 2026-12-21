import type { TranslationEntry, WordEdit } from '../../types/translation.ts'
import { getDisplayEntry, mergeDisplayEntry } from './displayEntry.ts'
import { createLoadedTranslations } from './validateTranslations.ts'

const translation: TranslationEntry = {
  thai: 'แมว',
  exampleEn: 'The cat sleeps.',
  exampleTh: 'แมวนอนหลับ',
  verified: false,
}
const edit = (fields: Partial<WordEdit> = {}): WordEdit => ({
  wordId: 'w',
  updatedAt: 1,
  ...fields,
})

describe('mergeDisplayEntry', () => {
  it('keeps the highlighted span only while the sentence is the shipped one', () => {
    const shipped = { ...translation, exampleEn: 'A zig.', exampleMark: 'zig' }
    expect(mergeDisplayEntry(shipped, undefined)?.exampleMark).toBe('zig')
    expect(mergeDisplayEntry(shipped, edit({ thai: 'คำ' }))?.exampleMark).toBe('zig')
    expect(mergeDisplayEntry(shipped, edit({ exampleEn: 'A zig.' }))?.exampleMark).toBe('zig')
    expect(mergeDisplayEntry(shipped, edit({ exampleEn: 'A zag.' }))).not.toHaveProperty(
      'exampleMark',
    )
  })

  it('returns undefined when neither source exists', () => {
    expect(mergeDisplayEntry(undefined, undefined)).toBeUndefined()
  })

  it('uses the shipped translation when there is no edit', () => {
    expect(mergeDisplayEntry(translation, undefined)).toEqual({ ...translation, edited: false })
  })

  it('an edit overrides only the fields it sets', () => {
    expect(mergeDisplayEntry(translation, edit({ thai: 'แมวน้อย' }))).toEqual({
      thai: 'แมวน้อย',
      exampleEn: 'The cat sleeps.',
      exampleTh: 'แมวนอนหลับ',
      verified: false,
      edited: true,
    })
    expect(
      mergeDisplayEntry(translation, edit({ exampleEn: 'A cat.', exampleTh: 'แมวตัวหนึ่ง' })),
    ).toMatchObject({
      thai: 'แมว',
      exampleEn: 'A cat.',
      exampleTh: 'แมวตัวหนึ่ง',
    })
  })

  it('an edit with no content fields keeps everything, but is marked edited', () => {
    expect(mergeDisplayEntry(translation, edit())).toEqual({ ...translation, edited: true })
  })

  it('verified comes from the edit when it has it', () => {
    expect(mergeDisplayEntry(translation, edit({ verified: true }))?.verified).toBe(true)
    expect(
      mergeDisplayEntry({ ...translation, verified: true }, edit({ verified: false }))?.verified,
    ).toBe(false)
    expect(mergeDisplayEntry({ ...translation, verified: true }, edit())?.verified).toBe(true)
  })

  it('an empty example in the edit removes that example', () => {
    const merged = mergeDisplayEntry(translation, edit({ exampleEn: '', exampleTh: '' }))
    expect(merged).toEqual({ thai: 'แมว', verified: false, edited: true })
    expect(merged).not.toHaveProperty('exampleEn')
  })

  it('an empty Thai edit is ignored: the card keeps its answer', () => {
    expect(mergeDisplayEntry(translation, edit({ thai: '' }))?.thai).toBe('แมว')
  })

  it('an edit alone (no shipped translation) is enough, if it has the Thai', () => {
    expect(mergeDisplayEntry(undefined, edit({ thai: 'สุนัข', verified: true }))).toEqual({
      thai: 'สุนัข',
      verified: true,
      edited: true,
    })
  })

  it('an edit without Thai and no shipped translation shows nothing', () => {
    expect(mergeDisplayEntry(undefined, edit({ exampleEn: 'A dog.' }))).toBeUndefined()
    expect(mergeDisplayEntry(undefined, edit({ thai: '' }))).toBeUndefined()
  })

  it('omits examples the translation does not have', () => {
    const merged = mergeDisplayEntry({ thai: 'ก', verified: false }, undefined)
    expect(merged).toEqual({ thai: 'ก', verified: false, edited: false })
  })
})

describe('getDisplayEntry', () => {
  const translations = createLoadedTranslations({ a: translation })
  const edits = new Map<string, WordEdit>([
    ['a', edit({ wordId: 'a', thai: 'ใหม่' })],
    ['b', edit({ wordId: 'b', thai: 'เฉพาะแก้ไข' })],
  ])

  it('looks both sources up by word id', () => {
    expect(getDisplayEntry('a', { translations, edits })?.thai).toBe('ใหม่')
    expect(getDisplayEntry('b', { translations, edits })?.thai).toBe('เฉพาะแก้ไข')
    expect(getDisplayEntry('a', { translations, edits: new Map() })?.thai).toBe('แมว')
  })

  it('returns undefined for a word with neither', () => {
    expect(getDisplayEntry('zzz', { translations, edits })).toBeUndefined()
  })
})
