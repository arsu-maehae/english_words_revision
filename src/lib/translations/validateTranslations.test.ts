import { ResourceLoadError } from '../resource/fetchJson.ts'
import {
  getTranslation,
  TranslationsLoadError,
  validateTranslations,
} from './validateTranslations.ts'

const entry = {
  thai: 'ธนาคาร',
  exampleEn: 'I went to the bank.',
  exampleTh: 'ฉันไปธนาคาร',
  verified: false,
}

describe('validateTranslations', () => {
  it('accepts a valid map and exposes it', () => {
    const loaded = validateTranslations({ w1: entry, w2: { thai: 'ก', verified: true } })
    expect(loaded.map.w1).toEqual(entry)
    expect(loaded.getTranslation('w2')).toEqual({ thai: 'ก', verified: true })
  })

  it('accepts an empty map: missing translations are normal', () => {
    expect(validateTranslations({}).map).toEqual({})
  })

  it('getTranslation returns undefined for a missing word', () => {
    const loaded = validateTranslations({ w1: entry })
    expect(loaded.getTranslation('w9')).toBeUndefined()
    expect(getTranslation({ w1: entry }, 'w9')).toBeUndefined()
  })

  it('getTranslation does not return inherited properties', () => {
    expect(validateTranslations({}).getTranslation('constructor')).toBeUndefined()
    expect(validateTranslations({}).getTranslation('toString')).toBeUndefined()
  })

  it.each([
    ['an array', []],
    ['null', null],
    ['a string', 'x'],
  ])('rejects %s', (_name, json) => {
    expect(() => validateTranslations(json)).toThrow(/not an object/)
  })

  it.each([
    ['a non-object entry', { w1: 'x' }, /"w1" is not an object/],
    ['a missing thai', { w1: { verified: false } }, /"thai"/],
    ['an empty thai', { w1: { thai: '', verified: false } }, /"thai"/],
    ['a non-string thai', { w1: { thai: 5, verified: false } }, /"thai"/],
    ['a non-string exampleEn', { w1: { thai: 'ก', exampleEn: 1, verified: false } }, /example/],
    ['a non-string exampleTh', { w1: { thai: 'ก', exampleTh: [], verified: false } }, /example/],
    ['a missing verified', { w1: { thai: 'ก' } }, /"verified"/],
    ['a non-boolean verified', { w1: { thai: 'ก', verified: 'no' } }, /"verified"/],
  ])('rejects %s', (_name, json, message) => {
    expect(() => validateTranslations(json)).toThrow(message)
    expect(() => validateTranslations(json)).toThrow(TranslationsLoadError)
  })

  it('is a ResourceLoadError, like the vocab errors', () => {
    expect(() => validateTranslations(null)).toThrow(ResourceLoadError)
  })
})
