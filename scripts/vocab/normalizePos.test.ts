// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { DataError } from './errors.ts'
import { normalizePos } from './normalizePos.ts'

describe('normalizePos', () => {
  it.each([
    ['n.', ['noun']],
    ['v.', ['verb']],
    ['adj.', ['adjective']],
    ['adv.', ['adverb']],
    ['prep.', ['preposition']],
    ['conj.', ['conjunction']],
    ['det.', ['determiner']],
    ['pron.', ['pronoun']],
    ['exclam.', ['exclamation']],
    ['number', ['number']],
    ['modal v.', ['modal-verb']],
    ['auxiliary v.', ['auxiliary-verb']],
    ['indefinite article', ['article']],
    ['definite article', ['article']],
    ['infinitive marker', ['infinitive-marker']],
  ])('maps %s', (raw, expected) => {
    expect(normalizePos(raw)).toEqual(expected)
  })

  it.each([
    ['det./pron.', ['determiner', 'pronoun']],
    ['number/det.', ['number', 'determiner']],
    ['exclam./n.', ['exclamation', 'noun']],
    ['det./pron./adv.', ['determiner', 'pronoun', 'adverb']],
    ['pron./det.', ['pronoun', 'determiner']],
  ])('splits combined value %s', (raw, expected) => {
    expect(normalizePos(raw)).toEqual(expected)
  })

  it('removes repeated parts of speech', () => {
    expect(normalizePos('n./n.')).toEqual(['noun'])
  })

  it.each(['noun', 'x.', '', 'n./xyz.', 'N.', 'toString'])('fails on unknown value "%s"', (raw) => {
    expect(() => normalizePos(raw)).toThrow(DataError)
  })

  it('names the offending token in the error', () => {
    expect(() => normalizePos('n./wat.')).toThrow(/"wat\."/)
  })
})
