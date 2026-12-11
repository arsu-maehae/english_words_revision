import { compareNewCardOrder, hashString } from './newCardOrder.ts'

describe('hashString', () => {
  it('is deterministic and an unsigned 32-bit integer', () => {
    expect(hashString('3000-abandon-v')).toBe(hashString('3000-abandon-v'))
    for (const text of ['', 'a', '3000-abandon-v', 'ไทย']) {
      const hash = hashString(text)
      expect(Number.isInteger(hash)).toBe(true)
      expect(hash).toBeGreaterThanOrEqual(0)
      expect(hash).toBeLessThan(2 ** 32)
    }
  })

  it('matches known FNV-1a values (so the order never silently changes)', () => {
    expect(hashString('')).toBe(0x811c9dc5)
    expect(hashString('a')).toBe(0xe40c292c)
    expect(hashString('foobar')).toBe(0xbf9cf968)
  })

  it('spreads similar ids apart', () => {
    const hashes = new Set(
      Array.from({ length: 500 }, (_, i) => hashString(`3000-A1-${String(i)}`)),
    )
    expect(hashes.size).toBe(500)
  })
})

describe('compareNewCardOrder', () => {
  it('is a consistent total order that does not follow the alphabet', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `3000-word${String(i).padStart(2, '0')}-n`)
    const sorted = [...ids].sort(compareNewCardOrder)
    expect(sorted).not.toEqual(ids)
    expect([...ids].reverse().sort(compareNewCardOrder)).toEqual(sorted)
    expect(compareNewCardOrder('x', 'x')).toBe(0)
  })
})
