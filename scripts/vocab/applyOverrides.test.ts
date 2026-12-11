// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { applyOverrides, parseOverrides } from './applyOverrides.ts'
import { DataError } from './errors.ts'
import { entry } from './fixtures.ts'
import type { Override } from './types.ts'

const abolish: Override = {
  match: { list: '5000', word: 'Abolish', pos: 'v.' },
  set: { word: 'abolish' },
  reason: 'stray capital in source',
}
const diplomatic: Override = {
  match: { list: '5000', word: 'diplomatic', pos: 'n.' },
  set: { pos: 'adj.' },
  reason: 'source typo',
}

describe('applyOverrides', () => {
  it('changes the word of the matching row only', () => {
    const rows = [
      entry({ list: '5000', word: 'Abolish', posRaw: 'v.', pos: ['verb'] }),
      entry({ list: '3000', word: 'Abolish', posRaw: 'v.', pos: ['verb'] }),
    ]
    const { entries, applied } = applyOverrides(rows, [abolish])
    expect(entries[0]).toMatchObject({ word: 'abolish', rawWord: 'Abolish', flags: ['overridden'] })
    expect(entries[1]?.word).toBe('Abolish')
    expect(applied).toHaveLength(1)
    expect(applied[0]?.matched).toEqual([{ row: 1, word: 'Abolish', posRaw: 'v.' }])
  })

  it('changes and re-normalizes the pos', () => {
    const rows = [entry({ list: '5000', word: 'diplomatic', posRaw: 'n.', pos: ['noun'] })]
    const { entries } = applyOverrides(rows, [diplomatic])
    expect(entries[0]).toMatchObject({ posRaw: 'adj.', pos: ['adjective'], rawPos: 'n.' })
  })

  it('does not mutate its input', () => {
    const rows = [entry({ list: '5000', word: 'Abolish', posRaw: 'v.' })]
    applyOverrides(rows, [abolish])
    expect(rows[0]?.word).toBe('Abolish')
    expect(rows[0]?.flags).toEqual([])
  })

  it('fails when an override matches no row (stale override)', () => {
    const rows = [entry({ list: '5000', word: 'abolish', posRaw: 'v.' })]
    expect(() => applyOverrides(rows, [abolish])).toThrow(/Stale override/)
    expect(() => applyOverrides(rows, [abolish])).toThrow(DataError)
  })

  it('fails when an override sets an unknown pos', () => {
    const bad: Override = { ...diplomatic, set: { pos: 'nonsense.' } }
    const rows = [entry({ list: '5000', word: 'diplomatic', posRaw: 'n.' })]
    expect(() => applyOverrides(rows, [bad])).toThrow(/Unknown part of speech/)
  })
})

describe('parseOverrides', () => {
  it('accepts a valid file', () => {
    expect(parseOverrides([abolish, diplomatic])).toHaveLength(2)
  })

  it.each([
    ['not an array', {}],
    ['missing reason', [{ match: abolish.match, set: abolish.set }]],
    ['empty set', [{ ...abolish, set: {} }]],
    ['bad list', [{ ...abolish, match: { ...abolish.match, list: '4000' } }]],
    ['duplicate key', [abolish, abolish]],
  ])('rejects %s', (_name, json) => {
    expect(() => parseOverrides(json)).toThrow(DataError)
  })
})
