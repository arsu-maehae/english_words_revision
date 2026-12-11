// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cleanWord } from './cleanWord.ts'

describe('cleanWord', () => {
  it('strips the trademark sign', () => {
    expect(cleanWord('Wi-Fi™')).toBe('Wi-Fi')
  })

  it('replaces curly apostrophes', () => {
    expect(cleanWord('o’clock')).toBe("o'clock")
  })

  it.each(['résumé', 'I', 'AI', 'IT', 'ID', 'OK', 'TV', 'T-shirt', 'Monday', 'May'])(
    'keeps accents and legitimate capitals: %s',
    (word) => {
      expect(cleanWord(word)).toBe(word)
    },
  )

  it('does not fix anything else (a stray capital stays for the overrides file)', () => {
    expect(cleanWord('Abolish')).toBe('Abolish')
  })
})
