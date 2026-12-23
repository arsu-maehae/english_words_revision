// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareWithBook, MAX_SHARED_RUN } from './bookOverlap.ts'
import { findHeadword, longestSharedRun, maskHeadword, wordsOf } from './bookText.ts'

// Every sentence here is made up for the tests.
describe('wordsOf', () => {
  it('lowers the case, straightens apostrophes and drops punctuation', () => {
    expect(wordsOf('It’s a “Fine” day, isn’t it?')).toEqual([
      "it's",
      'a',
      'fine',
      'day',
      "isn't",
      'it',
    ])
  })
})

describe('longestSharedRun', () => {
  const w = wordsOf
  it('finds the longest run in the same order', () => {
    const a = w('we saw the red kite fly over the old hill')
    const b = w('they said the red kite fly over a wall')
    expect(longestSharedRun(a, b)).toEqual({
      length: 5,
      words: ['the', 'red', 'kite', 'fly', 'over'],
    })
  })
  it('is zero for texts with nothing in common, and never joins across a break', () => {
    expect(longestSharedRun(w('a b c'), w('d e f')).length).toBe(0)
    expect(longestSharedRun(['a', '\0', 'b'], ['a', '\0', 'b']).length).toBe(1)
  })
})

describe('findHeadword', () => {
  it('finds an idiom with a slot for "one\'s" and inflected words', () => {
    const tokens = wordsOf('she hangs her hat up at night')
    expect(findHeadword(tokens, "hang one's hat up")).toEqual([[1, 5]])
  })
  it('lets sth and sb stand for a few words', () => {
    const tokens = wordsOf('they put the whole plan off again')
    expect(findHeadword(tokens, 'put sth off')).toEqual([[1, 6]])
  })
  it('masks the match and nothing else', () => {
    expect(maskHeadword(wordsOf('we kick the bucket now'), 'kick the bucket')).toEqual([
      'we',
      '\0',
      '\0',
      '\0',
      'now',
    ])
  })
})

describe('compareWithBook', () => {
  const book = [
    {
      id: 'b1',
      headword: 'kick the bucket',
      field: 'example',
      text: 'The old dog will kick the bucket soon, so we feed it well every day.',
    },
    {
      id: 'b2',
      headword: 'spill the beans',
      field: 'meaning_en',
      text: 'tell a secret by mistake',
    },
  ]
  const own = (text: string, field = 'example_en', headword = 'kick the bucket') => [
    { id: 'o1', headword, field, text },
  ]

  it('fails on a shared run of six words, in any entry, and not on five', () => {
    const five = compareWithBook(
      own('Then feed it well every day, said Tom.', 'example_en', 'other thing'),
      book,
    )
    expect(five.maxRun).toBe(5)
    expect(five.failures).toEqual([])
    const six = compareWithBook(
      own('Now we feed it well every day, said Tom.', 'example_en', 'other thing'),
      book,
    )
    expect(six.maxRun).toBe(MAX_SHARED_RUN)
    expect(six.failures[0]).toMatchObject({ id: 'o1', against: 'b1', run: 6, identical: false })
  })

  it('fails on identical text, even a short one', () => {
    const report = compareWithBook(
      own('Tell a secret by mistake!', 'meaning_en', 'spill the beans'),
      book,
    )
    expect(report.failures).toEqual([
      expect.objectContaining({ identical: true, against: 'b2', againstField: 'meaning_en' }),
    ])
  })

  it('leaves the headword out: a shared idiom is not copying', () => {
    const report = compareWithBook(own('My uncle will kick the bucket next year, they say.'), book)
    expect(report.failures).toEqual([])
    // Without the headword the two sentences share only "will".
    expect(report.maxRun).toBeLessThan(3)
  })

  it('accepts a text that shares nothing', () => {
    const report = compareWithBook(
      own('A kind way to say someone has passed away.', 'meaning_en'),
      book,
    )
    expect(report).toMatchObject({ failures: [], maxRun: 0 })
  })
})
