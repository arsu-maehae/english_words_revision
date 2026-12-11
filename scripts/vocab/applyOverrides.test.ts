// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { applyOverrides, parseOverrides } from './applyOverrides.ts'
import { DataError } from './errors.ts'
import { entry } from './fixtures.ts'
import { assignIds } from './makeId.ts'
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

/** Two byte-identical rows, like "tear n. B2" in the source. */
const twoTears = () => [
  entry({ word: 'tear', level: 'B2', row: 10 }),
  entry({ word: 'tear', level: 'B2', row: 11 }),
]

describe('applyOverrides: set', () => {
  it('changes the word of the matching row only', () => {
    const rows = [
      entry({ list: '5000', word: 'Abolish', posRaw: 'v.', pos: ['verb'] }),
      entry({ list: '3000', word: 'Abolish', posRaw: 'v.', pos: ['verb'] }),
    ]
    const { entries, applied } = applyOverrides(rows, [abolish])
    expect(entries[0]).toMatchObject({ word: 'abolish', rawWord: 'Abolish', flags: ['overridden'] })
    expect(entries[1]?.word).toBe('Abolish')
    expect(applied).toHaveLength(1)
    expect(applied[0]?.target).toEqual({
      row: 1,
      word: 'Abolish',
      posRaw: 'v.',
      level: 'A1',
      note: undefined,
    })
  })

  it('changes and re-normalizes the pos', () => {
    const rows = [entry({ list: '5000', word: 'diplomatic', posRaw: 'n.', pos: ['noun'] })]
    const { entries } = applyOverrides(rows, [diplomatic])
    expect(entries[0]).toMatchObject({ posRaw: 'adj.', pos: ['adjective'], rawPos: 'n.' })
  })

  it('sets a note', () => {
    const { entries } = applyOverrides(
      [entry({ word: 'ring' })],
      [{ match: { list: '3000', word: 'ring', pos: 'n.' }, set: { note: 'sound' }, reason: 'r' }],
    )
    expect(entries[0]?.note).toBe('sound')
  })

  it('changes the generated id when a note is set (ids are made after overrides)', () => {
    const rows = twoTears()
    expect(assignIds(rows).map((e) => e.id)).toEqual(['3000-tear-n', '3000-tear-n-2'])

    const { entries } = applyOverrides(rows, [
      {
        match: { list: '3000', word: 'tear', pos: 'n.', occurrence: 1 },
        set: { note: 'rip/hole' },
        reason: 'r',
      },
      {
        match: { list: '3000', word: 'tear', pos: 'n.', occurrence: 2 },
        set: { note: 'from the eye' },
        reason: 'r',
      },
    ])
    const ids = assignIds(entries)
    expect(ids.map((e) => e.id)).toEqual(['3000-tear-n-rip-hole', '3000-tear-n-from-the-eye'])
    expect(ids.every((e) => !e.flags.includes('duplicate-no-note'))).toBe(true)
  })

  it('does not mutate its input', () => {
    const rows = [entry({ list: '5000', word: 'Abolish', posRaw: 'v.' })]
    applyOverrides(rows, [abolish])
    expect(rows[0]?.word).toBe('Abolish')
    expect(rows[0]?.flags).toEqual([])
  })

  it('fails when an override sets an unknown pos', () => {
    const bad: Override = { ...diplomatic, set: { pos: 'nonsense.' } }
    const rows = [entry({ list: '5000', word: 'diplomatic', posRaw: 'n.' })]
    expect(() => applyOverrides(rows, [bad])).toThrow(/Unknown part of speech/)
  })
})

describe('applyOverrides: occurrence', () => {
  const tearOverride = (occurrence: number | undefined, note: string): Override => ({
    match: {
      list: '3000',
      word: 'tear',
      pos: 'n.',
      ...(occurrence === undefined ? {} : { occurrence }),
    },
    set: { note },
    reason: 'r',
  })

  it('selects the Nth row among identical rows', () => {
    const { entries } = applyOverrides(twoTears(), [tearOverride(2, 'from the eye')])
    expect(entries.map((e) => [e.row, e.note])).toEqual([
      [10, undefined],
      [11, 'from the eye'],
    ])
    const first = applyOverrides(twoTears(), [tearOverride(1, 'rip/hole')])
    expect(first.entries.map((e) => [e.row, e.note])).toEqual([
      [10, 'rip/hole'],
      [11, undefined],
    ])
  })

  it('counts rows by raw word + raw pos only (a different pos is not counted)', () => {
    const rows = [entry({ word: 'tear', posRaw: 'v.', pos: ['verb'], row: 1 }), ...twoTears()]
    const { entries } = applyOverrides(rows, [tearOverride(1, 'rip/hole')])
    expect(entries.map((e) => e.note)).toEqual([undefined, 'rip/hole', undefined])
  })

  it('counts original rows, so a drop does not shift another override', () => {
    const rows = twoTears()
    const { entries, dropped } = applyOverrides(rows, [
      { match: { list: '3000', word: 'tear', pos: 'n.', occurrence: 1 }, drop: true, reason: 'r' },
      tearOverride(2, 'from the eye'),
    ])
    expect(dropped.map((d) => d.entry.row)).toEqual([10])
    expect(entries.map((e) => [e.row, e.note])).toEqual([[11, 'from the eye']])
  })

  it('fails when several rows match and no occurrence is given', () => {
    expect(() => applyOverrides(twoTears(), [tearOverride(undefined, 'x')])).toThrow(
      /Ambiguous override.*matches 2 rows.*data rows 10, 11.*occurrence/,
    )
  })

  it('fails when the occurrence is out of range (stale override)', () => {
    expect(() => applyOverrides(twoTears(), [tearOverride(3, 'x')])).toThrow(
      /Stale override.*occurrence 3.*only 2 row\(s\) match/,
    )
  })

  it('fails when two overrides target the same row', () => {
    expect(() => applyOverrides(twoTears(), [tearOverride(1, 'a'), tearOverride(1, 'b')])).toThrow(
      /Conflicting overrides/,
    )
  })
})

describe('applyOverrides: drop', () => {
  const dropAn: Override = {
    match: { list: '3000', word: 'an', pos: 'indefinite article' },
    drop: true,
    reason: 'duplicate of "a, an"',
  }
  const article = { posRaw: 'indefinite article', pos: ['article' as const] }

  it('removes the row and reports it', () => {
    const rows = [
      entry({ word: 'a, an', rawWord: 'a, an', ...article, row: 1 }),
      entry({ word: 'an', ...article, row: 2 }),
    ]
    const { entries, dropped, applied } = applyOverrides(rows, [dropAn])
    expect(entries.map((e) => e.word)).toEqual(['a, an'])
    expect(dropped).toHaveLength(1)
    expect(dropped[0]).toMatchObject({
      reason: 'duplicate of "a, an"',
      entry: { word: 'an', row: 2 },
    })
    expect(applied).toHaveLength(1)
  })

  it('fails when the row to drop does not exist (stale override)', () => {
    expect(() => applyOverrides([entry({ word: 'x' })], [dropAn])).toThrow(/Stale override/)
  })
})

describe('applyOverrides: stale overrides', () => {
  it('fails when an override matches no row', () => {
    const rows = [entry({ list: '5000', word: 'abolish', posRaw: 'v.' })]
    expect(() => applyOverrides(rows, [abolish])).toThrow(/Stale override/)
    expect(() => applyOverrides(rows, [abolish])).toThrow(DataError)
  })
})

describe('parseOverrides', () => {
  it('accepts set and drop overrides, with and without occurrence', () => {
    const parsed = parseOverrides([
      abolish,
      {
        match: { list: '3000', word: 'tear', pos: 'n.', occurrence: 2 },
        set: { note: 'n' },
        reason: 'r',
      },
      { match: { list: '3000', word: 'an', pos: 'indefinite article' }, drop: true, reason: 'r' },
    ])
    expect(parsed).toHaveLength(3)
    expect(parsed[1]?.match.occurrence).toBe(2)
    expect(parsed[2]?.drop).toBe(true)
  })

  it('allows the same row criteria with different occurrences', () => {
    const base = {
      match: { list: '3000', word: 'tear', pos: 'n.' },
      set: { note: 'n' },
      reason: 'r',
    }
    expect(() =>
      parseOverrides([
        { ...base, match: { ...base.match, occurrence: 1 } },
        { ...base, match: { ...base.match, occurrence: 2 } },
      ]),
    ).not.toThrow()
  })

  it.each([
    ['not an array', {}],
    ['missing reason', [{ match: abolish.match, set: abolish.set }]],
    ['empty set', [{ ...abolish, set: {} }]],
    ['unknown set field', [{ ...abolish, set: { level: 'A1' } }]],
    ['both set and drop', [{ ...abolish, drop: true }]],
    ['neither set nor drop', [{ match: abolish.match, reason: 'r' }]],
    ['drop that is not true', [{ match: abolish.match, drop: false, reason: 'r' }]],
    ['bad list', [{ ...abolish, match: { ...abolish.match, list: '4000' } }]],
    ['zero occurrence', [{ ...abolish, match: { ...abolish.match, occurrence: 0 } }]],
    ['fractional occurrence', [{ ...abolish, match: { ...abolish.match, occurrence: 1.5 } }]],
    ['string occurrence', [{ ...abolish, match: { ...abolish.match, occurrence: '1' } }]],
    ['duplicate key', [abolish, abolish]],
  ])('rejects %s', (_name, json) => {
    expect(() => parseOverrides(json)).toThrow(DataError)
  })
})
