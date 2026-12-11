// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { countWords, exampleMentionsWord, hasThaiCharacters, styleIssues } from './checks.ts'

describe('hasThaiCharacters', () => {
  it.each([
    ['ธนาคาร', true],
    ['bank (ธนาคาร)', true],
    ['฀', true],
    ['๿', true],
    ['bank', false],
    ['', false],
    ['日本語', false],
    ['෿຀', false],
  ])('%j -> %s', (text, expected) => {
    expect(hasThaiCharacters(text)).toBe(expected)
  })
})

describe('countWords', () => {
  it('counts whitespace-separated words', () => {
    expect(countWords('I like tea.')).toBe(3)
    expect(countWords('  spaced   out  ')).toBe(2)
    expect(countWords('')).toBe(0)
  })
})

describe('exampleMentionsWord', () => {
  it.each([
    ['bank', 'I went to the bank.'],
    ['bank', 'The Banks are closed.'],
    ['arrive', 'The train arrives at six.'],
    ['beautiful', 'What a beautiful day!'],
    ['April', 'My birthday is in april.'],
    ['at', 'The shop opens at nine.'],
    ['be', 'The letter will be sent.'],
    ['a, an', 'She has a dog.'],
    ['a, an', 'He ate an apple.'],
    ['because of', 'We stayed in because of rain.'],
    ['résumé', 'Send your résumé today.'],
    ['T-shirt', 'He wore a T-shirt.'],
    ["o'clock", "It is six o'clock."],
  ])('%j appears in %j', (word, example) => {
    expect(exampleMentionsWord(word, example)).toBe(true)
  })

  it.each([
    ['bank', 'I went to the shop.'],
    ['bank', 'The river flows slowly.'],
    ['at', 'The cat sat quietly.'],
    ['be', 'I am a teacher.'],
    ['arrive', 'The train came early.'],
    ['a, an', 'The dog is big.'],
  ])('%j does not appear in %j', (word, example) => {
    expect(exampleMentionsWord(word, example)).toBe(false)
  })

  it('matches the first 4 letters at the start of a word, not in the middle', () => {
    expect(exampleMentionsWord('bank', 'She embanked the river.')).toBe(false)
    expect(exampleMentionsWord('make', 'She makes tea.')).toBe(true)
    expect(exampleMentionsWord('make', 'She is making tea.')).toBe(false)
  })

  it('does not treat regex characters in a word as syntax', () => {
    expect(exampleMentionsWord('a.b', 'axb')).toBe(false)
    expect(exampleMentionsWord('(x)', 'no match')).toBe(false)
  })
})

describe('styleIssues', () => {
  it('accepts a clean entry', () => {
    expect(styleIssues('แก้ว, กระจก', 'She drank a glass of milk.')).toEqual([])
    expect(styleIssues('ถูก, กำลัง (กริยาช่วยที่ใช้สร้างประโยคกรรม)')).toEqual([])
  })

  it('flags more than one usage note', () => {
    expect(styleIssues('ถูก, กำลัง (ประโยคกรรม) (รูปกำลังทำ)')).toContain('multiple-notes')
  })

  it('flags a usage note that is not at the end', () => {
    expect(styleIssues('ใด ๆ (ใช้ในคำถาม), ใดก็ได้')).toContain('note-not-at-end')
  })

  it('flags the single ellipsis character, not three full stops', () => {
    expect(styleIssues('\u2026ที่แล้ว')).toContain('ellipsis-character')
    expect(styleIssues('...ที่แล้ว')).toEqual([])
    expect(styleIssues('ที่แล้ว', 'Wait\u2026 what?')).toContain('ellipsis-character')
  })

  it('flags a bare particle listed as a meaning, but not inside a longer meaning', () => {
    expect(styleIssues('บ้าง, เลย, ใด ๆ')).toContain('particle-as-meaning')
    expect(styleIssues('ทำเลย (ใช้ในประโยคคำสั่ง)')).toEqual([])
  })

  it('flags more than 3 meanings, ignoring commas inside a note', () => {
    expect(styleIssues('หนึ่ง, สอง, สาม, สี่')).toContain('too-many-meanings')
    expect(styleIssues('หนึ่ง, สอง, สาม')).toEqual([])
    expect(styleIssues('หนึ่ง, สอง (a, b, c, d)')).toEqual([])
  })

  it('exempts kinship-style entries where every item has its own gloss', () => {
    expect(styleIssues('ป้า (พี่สาวของพ่อหรือแม่), น้า (น้องสาวของแม่), อา (น้องสาวของพ่อ)')).toEqual([])
    expect(styleIssues('ลุง (ก), น้า (ข), อา (ค), ปู่ (ง)')).toEqual([])
  })

  it('does not exempt an entry where only some items have a gloss', () => {
    expect(styleIssues('ป้า (ก), น้า (ข), อา')).toContain('multiple-notes')
  })

  it('flags an English example over 12 words', () => {
    const twelve = 'one two three four five six seven eight nine ten eleven twelve'
    expect(styleIssues('คำ', twelve)).toEqual([])
    expect(styleIssues('คำ', `${twelve} thirteen`)).toContain('example-over-12-words')
  })
})
