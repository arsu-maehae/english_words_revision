// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../src/lib/vocab/testFixtures.ts'
import type { TranslationEntry } from '../../src/types/translation.ts'
import type { VocabEntry } from '../../src/types/vocab.ts'
import { checkExamples, usesHeadword } from './checkExamples.ts'

const good: TranslationEntry = {
  thai: 'คำ',
  exampleEn: 'They zigged past the gate.',
  exampleTh: 'ประโยค',
  exampleMark: 'zigged',
  verified: false,
}

const problemsOf = (word: Partial<VocabEntry>, translation: Partial<TranslationEntry>) => {
  const entry = makeEntry({ id: 'x-1', word: 'zig', ...word })
  return checkExamples([entry], { 'x-1': { ...good, ...translation } }).map((p) => p.problem)
}

describe('checkExamples', () => {
  it('accepts a good example', () => {
    expect(problemsOf({}, {})).toEqual([])
  })

  it.each([
    ['no English example', { exampleEn: '' }],
    ['no Thai example', { exampleTh: '' }],
    ['3 words (allowed 4-15)', { exampleEn: 'They zigged off.' }],
    ['more than one sentence', { exampleEn: 'They zigged off. It was late.' }],
    ['no final punctuation', { exampleEn: 'They zigged past the gate' }],
    ['the Thai example has no Thai characters', { exampleTh: 'sentence' }],
    ['no highlighted span', { exampleMark: '' }],
    ['"zagged" occurs 0 times', { exampleMark: 'zagged' }],
    ['"the" occurs 2 times', { exampleEn: 'The zig is by the gate.', exampleMark: 'the' }],
  ])('reports: %s', (problem, change) => {
    expect(problemsOf({}, change)).toContain(problem)
  })

  it('reports a sentence that highlights another word', () => {
    expect(problemsOf({}, { exampleMark: 'gate' })).toEqual([
      '"gate" does not use the headword "zig"',
    ])
  })

  it('reports a copied sense label, unless it is part of the headword', () => {
    expect(problemsOf({ sense: 'GATE' }, {})).toEqual(['repeats the sense label "gate"'])
    expect(problemsOf({ sense: 'BEFORE/GATE' }, {})).toEqual(['repeats the sense label "gate"'])
    expect(problemsOf({ sense: 'ZIGGED' }, { exampleMark: 'zigged' })).toHaveLength(1)
  })

  it('reports two entries with the same sentence', () => {
    const entries = [makeEntry({ id: 'x-1', word: 'zig' }), makeEntry({ id: 'x-2', word: 'zig' })]
    expect(checkExamples(entries, { 'x-1': good, 'x-2': good })).toEqual([
      { id: 'x-2', problem: 'same English example as x-1' },
      { id: 'x-2', problem: 'same Thai example as x-1' },
    ])
  })
})

describe('usesHeadword', () => {
  it.each([
    ['zigged', 'zig'],
    ['zig ... off', 'zig off sth or zig sth off'],
    ['took ... up', 'take sth up'],
    ['was to zag', 'be to zag'],
    ['the red zag', 'the red/blue, etc. zag'],
    ['zagged a dream', 'zag an ambition/dream, etc.'],
    ['am zagged to', 'be zagged to do sth'],
    ['zigging with', 'zig (over) with zags/zigs, etc.'],
    // A slot such as "oneself" or "sb" is not a word the sentence must hold.
    ['was beside himself', 'be beside oneself'],
    ['stank of', 'stink of sth'],
    ['bit the dust', 'bite the dust'],
  ])('accepts "%s" for "%s"', (mark, headword) => {
    expect(usesHeadword(mark, headword)).toBe(true)
  })

  it.each([
    ['zigged', 'zig off sth'],
    ['zagged', 'zig'],
  ])('rejects "%s" for "%s"', (mark, headword) => {
    expect(usesHeadword(mark, headword)).toBe(false)
  })
})
