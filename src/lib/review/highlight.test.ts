import { highlightExample, splitByHeadword, splitByMark, type TextPart } from './highlight.ts'

const marked = (text: string, headword: string) =>
  splitByHeadword(text, headword)
    .map((p) => (p.highlight ? `[${p.text}]` : p.text))
    .join('')

describe('splitByHeadword', () => {
  it('highlights the headword', () => {
    expect(marked('I will abandon the plan.', 'abandon')).toBe('I will [abandon] the plan.')
  })

  it('highlights inflections of a long headword by its first four letters', () => {
    expect(marked('They abandoned the car.', 'abandon')).toBe('They [abandoned] the car.')
    expect(marked('He is traveling a lot.', 'travel')).toBe('He is [traveling] a lot.')
    expect(marked('She studies hard.', 'study')).toBe('She [studies] hard.')
  })

  it('is case-insensitive and keeps the original capitalisation', () => {
    expect(marked('Black is my colour.', 'black')).toBe('[Black] is my colour.')
  })

  it('short headwords match whole words, with common endings', () => {
    expect(marked('The kids play.', 'kid')).toBe('The [kids] play.')
    expect(marked('He uses it, used it, is using it.', 'use')).toBe(
      'He [uses] it, [used] it, is [using] it.',
    )
    expect(marked('I work six days a week.', 'day')).toBe('I work six [days] a week.')
  })

  it('short headwords do not match inside other words', () => {
    expect(marked('The cat sat on the mat and ate.', 'at')).toBe('The cat sat on the mat and ate.')
    expect(marked('Dayton is a city.', 'day')).toBe('Dayton is a city.')
  })

  it('does not match a longer word that merely contains the headword', () => {
    expect(marked('A forebear arrived.', 'bear')).toBe('A forebear arrived.')
  })

  it('highlights every occurrence', () => {
    expect(marked('Bank to bank.', 'bank')).toBe('[Bank] to [bank].')
  })

  it('uses the first word of a multi-word headword', () => {
    expect(marked('Please look after the baby.', 'look after')).toBe(
      'Please [look] after the baby.',
    )
  })

  it('handles variants separated by commas', () => {
    expect(marked('He bought an apple.', 'a, an')).toBe('He bought [an] apple.')
  })

  it('returns one plain part when nothing matches (e.g. an irregular form)', () => {
    expect(splitByHeadword('He stole my bike.', 'steal')).toEqual([
      { text: 'He stole my bike.', highlight: false },
    ])
  })

  it('handles an empty text or headword', () => {
    expect(splitByHeadword('', 'cat')).toEqual([])
    expect(splitByHeadword('A cat.', '')).toEqual([{ text: 'A cat.', highlight: false }])
  })

  it('escapes regex characters in the headword', () => {
    expect(() => splitByHeadword('Hello (world).', 'a.b*')).not.toThrow()
  })

  it('the parts always join back to the original text', () => {
    const text = 'Abandon ship! They abandoned it; abandoning is sad.'
    expect(
      splitByHeadword(text, 'abandon')
        .map((p) => p.text)
        .join(''),
    ).toBe(text)
  })
})

const show = (parts: TextPart[] | undefined) =>
  parts?.map((p) => (p.highlight ? `[${p.text}]` : p.text)).join('')

describe('splitByMark', () => {
  it('highlights exactly the named words', () => {
    expect(show(splitByMark('They zigged off the page.', 'zigged off'))).toBe(
      'They [zigged off] the page.',
    )
  })

  it('highlights parts that are apart, in order, with "..." or "…"', () => {
    for (const mark of ['zig ... off', 'zig … off']) {
      expect(show(splitByMark('Please zig the meeting off.', mark))).toBe(
        'Please [zig] the meeting [off].',
      )
    }
  })

  it('takes whole words only', () => {
    expect(show(splitByMark('The official is off.', 'off'))).toBe('The official is [off].')
  })

  it('is undefined when a part is missing or out of order', () => {
    expect(splitByMark('Zig it now.', 'zig ... off')).toBeUndefined()
    expect(splitByMark('Off we zig.', 'zig ... off')).toBeUndefined()
    expect(splitByMark('Zig it now.', '')).toBeUndefined()
  })
})

describe('highlightExample', () => {
  it('uses the span, and the headword when there is none or it is not there', () => {
    expect(show(highlightExample('A zagged zig.', 'zagging', 'zig'))).toBe('A zagged [zig].')
    expect(show(highlightExample('A zagged zig.', 'zagging'))).toBe('A [zagged] zig.')
    expect(show(highlightExample('A zagged zig.', 'zagging', 'gone'))).toBe('A [zagged] zig.')
  })
})
