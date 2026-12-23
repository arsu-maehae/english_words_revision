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

describe('generateMark for idioms', () => {
  it.each([
    // A slot (sb, sth, one's) is skipped, so the words around it are joined with "...".
    ['zig sb zag', 'They zigged him and zagged again.', 'zigged ... zagged'],
    ['flim sth off', 'She flimmed it off at once.', 'flimmed ... off'],
    // A possessive slot may be filled by a short phrase.
    ["lose one's flim", 'He lost his old flim.', 'lost his old flim'],
    ['zork up the flam', 'They zorked up the flam.', 'zorked up the flam'],
    // An irregular form is found, and the exact word is preferred to a form.
    ['bite the dust', 'The old wall bit the dust.', 'bit the dust'],
    ['fly off the handle', 'He flew off the handle.', 'flew off the handle'],
    // "oneself" takes the word after it, and "(optional)" words are not needed.
    ['be beside oneself', 'He was beside himself with joy.', 'was beside himself'],
    ['flim (about)', 'We flimmed all day.', 'flimmed'],
    // A doubled last letter and a dropped "e".
    ['nip in the bud', 'She nipped it in the bud.', 'nipped ... in the bud'],
    ['make waves', 'He was making waves again.', 'making waves'],
    // Variants: the one the sentence uses.
    ["use one's noodle; use one's head", 'Use your head, please.', 'Use your head'],
  ])('finds "%s" in "%s"', (headword, sentence, mark) => {
    expect(generateMark(sentence, headword)).toBe(mark)
  })

  it('finds nothing when the sentence does not use the idiom', () => {
    expect(generateMark('The cat slept all day.', 'zig sb zag')).toBeUndefined()
  })
})
