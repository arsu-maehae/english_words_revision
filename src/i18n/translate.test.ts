import {
  DICTIONARIES,
  detectUiLanguage,
  formatNumber,
  interpolate,
  translate,
} from './translate.ts'
import { en } from './en.ts'
import { th } from './th.ts'

describe('dictionaries', () => {
  it('Thai has exactly the same keys as English', () => {
    expect(Object.keys(th).sort()).toEqual(Object.keys(en).sort())
  })

  it.each(Object.entries(DICTIONARIES))('every %s string is non-empty', (_language, dictionary) => {
    for (const [key, value] of Object.entries(dictionary)) {
      expect(value.trim(), key).not.toBe('')
    }
  })

  it('Thai strings use the same {placeholders} as English', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(th[key]), key).toEqual(placeholders(en[key]))
    }
  })

  it('Thai strings that are not names contain Thai characters', () => {
    const allowedLatinOnly = new Set(['app.name'])
    for (const [key, value] of Object.entries(th)) {
      if (!allowedLatinOnly.has(key)) expect(value, key).toMatch(/[฀-๿]/)
    }
  })
})

describe('interpolate', () => {
  it('fills {placeholders}, including numbers and repeats', () => {
    expect(interpolate('{a} and {a}, {n}', { a: 'x', n: 3 })).toBe('x and x, 3')
  })
  it('returns the text unchanged without params', () => {
    expect(interpolate('Hello {name}')).toBe('Hello {name}')
  })
  it('leaves an unknown placeholder visible', () => {
    expect(interpolate('Hi {name}', { other: 'x' })).toBe('Hi {name}')
  })
  it('does not treat inherited properties as params', () => {
    expect(interpolate('{toString}', {})).toBe('{toString}')
  })
})

describe('translate', () => {
  it('looks the key up in the chosen language', () => {
    expect(translate('en', 'nav.home')).toBe('Home')
    expect(translate('th', 'nav.home')).toBe(th['nav.home'])
  })
  it('interpolates params', () => {
    expect(translate('en', 'home.studyDeck', { deck: 'A1' })).toBe('Study A1')
    expect(translate('th', 'home.studyDeck', { deck: 'A1' })).toContain('A1')
  })
})

describe('detectUiLanguage', () => {
  it.each([
    ['th', 'th'],
    ['th-TH', 'th'],
    ['TH-th', 'th'],
    ['en-US', 'en'],
    ['de', 'en'],
    ['', 'en'],
    [undefined, 'en'],
  ] as const)('%s -> %s', (browser, expected) => {
    expect(detectUiLanguage(browser)).toBe(expected)
  })
})

describe('formatNumber', () => {
  it('groups digits', () => {
    expect(formatNumber(1234, 'en')).toBe('1,234')
    expect(formatNumber(1234, 'th')).toBe('1,234')
  })
})
