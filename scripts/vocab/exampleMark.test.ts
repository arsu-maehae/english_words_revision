// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { splitByMark } from '../../src/lib/review/highlight.ts'
import { checkExamples, usesHeadword } from './checkExamples.ts'
import { generateMark } from './exampleMark.ts'

describe('generateMark', () => {
  it.each([
    ['plonk', 'The plonk was loud and long.', 'plonk'],
    // The headword may already be an inflected form, or the sentence may inflect it.
    ['zorbling', 'They were zorbling down the hill.', 'zorbling'],
    ['zorble', 'They zorbled all afternoon.', 'zorbled'],
    ['flarb', 'The lamp flarbed twice and went out.', 'flarbed'],
    ['quarx', 'Two quarxes sat by the door.', 'quarxes'],
    ['Quarx', 'A quarx is a made-up thing.', 'quarx'],
    ['Quarx', 'We saw a Quarx there.', 'Quarx'],
    ['wing-flim', 'The wing-flim of the bird was slow.', 'wing-flim'],
  ])('finds "%s" in "%s"', (headword, sentence, mark) => {
    expect(generateMark(sentence, headword)).toBe(mark)
  })

  it('takes a headword of several words that stand together as one span', () => {
    expect(generateMark('A blue frond fell on the path.', 'blue frond')).toBe('blue frond')
    expect(generateMark('Blue fronds fell on the path.', 'blue frond')).toBe('Blue fronds')
  })

  it('joins words that are apart with "..."', () => {
    expect(generateMark('A flim and a flam were seen.', 'flim flam')).toBe('flim ... flam')
  })

  it('is undefined when the sentence does not use the headword', () => {
    expect(generateMark('Nothing here at all.', 'plonk')).toBeUndefined()
    expect(generateMark('A blue stone fell.', 'blue frond')).toBeUndefined()
  })

  it('does not take a longer word that only starts like it', () => {
    expect(generateMark('The category was wide.', 'cat')).toBeUndefined()
  })

  it('prefers the word itself to a similar one earlier in the sentence', () => {
    expect(generateMark('In the forest, he came to the fore.', 'fore')).toBe('fore')
  })

  it('names the first occurrence only', () => {
    expect(generateMark('A plonk, then another plonk.', 'plonk')).toBe('plonk')
  })

  it('gives a span that is in the sentence and passes the example check', () => {
    const sentence = 'They zorbled all afternoon.'
    const mark = generateMark(sentence, 'zorble')
    expect(mark).toBeDefined()
    expect(splitByMark(sentence, mark ?? '')).toBeDefined()
    expect(usesHeadword(mark ?? '', 'zorble')).toBe(true)
    expect(
      checkExamples([{ id: 'a', word: 'zorble' } as never], {
        a: {
          thai: 'ก',
          exampleEn: sentence,
          exampleTh: 'ประโยค',
          exampleMark: mark ?? '',
          verified: false,
        },
      }),
    ).toEqual([])
  })
})
