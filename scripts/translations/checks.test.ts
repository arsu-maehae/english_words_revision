// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { countWords, exampleMentionsWord, hasThaiCharacters } from './checks.ts'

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
