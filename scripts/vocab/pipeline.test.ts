// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildReport } from './buildReport.ts'
import { DataError } from './errors.ts'
import { HEADER } from './fixtures.ts'
import { buildVocab, serializeVocab, type SourceFile } from './pipeline.ts'
import type { Override } from './types.ts'

const csv3000 = [
  HEADER,
  '"a, an",indefinite article,A1,3000,',
  'an,indefinite article,A1,3000,',
  'autumn,n.,A1,3000,',
  'bank,n.,A1,3000,money',
  'bank,n.,B1,3000,river',
  'tear,n.,B2,3000,',
  'tear,n.,B2,3000,',
  'Wi-Fi™,n.,B1,3000,',
  'o’clock,adv.,A1,3000,',
  'second,det./number,A1,3000,next after the first',
].join('\r\n')

const csv5000 = [
  HEADER,
  'autumn,n.,C1,5000,',
  'Abolish,v.,C1,5000,',
  'diplomatic,n.,C1,5000,',
  'résumé,n.,B2,5000,',
  'specialize,v.,B1,5000,',
].join('\r\n')

const firstFile: SourceFile = { name: 'a.csv', list: '3000', text: csv3000, expectedRows: 10 }
const secondFile: SourceFile = { name: 'b.csv', list: '5000', text: csv5000, expectedRows: 5 }
const files: SourceFile[] = [firstFile, secondFile]

const firstOverride: Override = {
  match: { list: '5000', word: 'Abolish', pos: 'v.' },
  set: { word: 'abolish' },
  reason: 'stray capital in source',
}
const overrides: Override[] = [
  firstOverride,
  {
    match: { list: '5000', word: 'diplomatic', pos: 'n.' },
    set: { pos: 'adj.' },
    reason: 'source typo',
  },
]

describe('buildVocab', () => {
  const result = buildVocab(files, overrides)
  const byId = new Map(result.entries.map((e) => [e.id, e]))

  it('cleans words, normalizes pos and keeps note-distinguished duplicates', () => {
    expect(byId.get('3000-wi-fi-n')?.word).toBe('Wi-Fi')
    expect(byId.get('3000-o-clock-adv')?.word).toBe("o'clock")
    expect(byId.get('5000-resume-n')?.word).toBe('résumé')
    expect(byId.get('3000-second-det-number-next-after-the-first')?.pos).toEqual([
      'determiner',
      'number',
    ])
    expect(byId.has('3000-bank-n-money')).toBe(true)
    expect(byId.has('3000-bank-n-river')).toBe(true)
  })

  it('keeps no-note duplicates with -2 ids and flags', () => {
    expect(byId.get('3000-tear-n')?.flags).toEqual(['duplicate-no-note'])
    expect(byId.get('3000-tear-n-2')?.flags).toEqual(['duplicate-no-note'])
  })

  it('flags "a, an" / "an" as possible duplicates and keeps both', () => {
    expect(byId.get('3000-a-an-indefinite-article')?.flags).toEqual(['possible-duplicate'])
    expect(byId.get('3000-an-indefinite-article')?.flags).toEqual(['possible-duplicate'])
  })

  it('resolves a cross-list overlap to the 3000 entry', () => {
    expect(byId.get('3000-autumn-n')?.level).toBe('A1')
    expect(byId.has('5000-autumn-n')).toBe(false)
    expect(result.dropped.map((d) => d.entry.word)).toEqual(['autumn'])
  })

  it('applies overrides and flags unusual levels', () => {
    expect(byId.get('5000-abolish-v')).toMatchObject({ word: 'abolish', flags: ['overridden'] })
    expect(byId.get('5000-diplomatic-adj')).toMatchObject({ pos: ['adjective'], posRaw: 'adj.' })
    expect(byId.get('5000-specialize-v')?.flags).toEqual(['unusual-level'])
    expect(result.overrides).toHaveLength(2)
  })

  it('sorts by list, level, then word', () => {
    expect(result.entries.map((e) => [e.list, e.level, e.word])).toEqual([
      ['3000', 'A1', 'a, an'],
      ['3000', 'A1', 'an'],
      ['3000', 'A1', 'autumn'],
      ['3000', 'A1', 'bank'],
      ['3000', 'A1', "o'clock"],
      ['3000', 'A1', 'second'],
      ['3000', 'B1', 'bank'],
      ['3000', 'B1', 'Wi-Fi'],
      ['3000', 'B2', 'tear'],
      ['3000', 'B2', 'tear'],
      ['5000', 'B1', 'specialize'],
      ['5000', 'B2', 'résumé'],
      ['5000', 'C1', 'abolish'],
      ['5000', 'C1', 'diplomatic'],
    ])
  })

  it('dropping the standalone "an" by override clears the possible-duplicate flag', () => {
    const dropAn: Override = {
      match: { list: '3000', word: 'an', pos: 'indefinite article' },
      drop: true,
      reason: 'duplicate of "a, an"',
    }
    const out = buildVocab(files, [...overrides, dropAn])
    expect(out.entries.some((e) => e.id === '3000-an-indefinite-article')).toBe(false)
    expect(out.entries.find((e) => e.id === '3000-a-an-indefinite-article')?.flags).toEqual([])
    expect(out.droppedByOverride.map((d) => d.entry.word)).toEqual(['an'])
    expect(out.files.map((f) => f.droppedByOverride)).toEqual([1, 0])
    expect(buildReport(out)).toContain('## Dropped by override (1)')
  })

  it('disambiguates identical rows with occurrence overrides', () => {
    const notes: Override[] = [1, 2].map((occurrence) => ({
      match: { list: '3000', word: 'tear', pos: 'n.', occurrence },
      set: { note: occurrence === 1 ? 'rip/hole' : 'from the eye' },
      reason: 'two senses',
    }))
    const out = buildVocab(files, [...overrides, ...notes])
    const ids = out.entries.filter((e) => e.word === 'tear').map((e) => e.id)
    expect(ids).toEqual(['3000-tear-n-rip-hole', '3000-tear-n-from-the-eye'])
    expect(out.entries.some((e) => e.flags.includes('duplicate-no-note'))).toBe(false)
  })

  it('has unique ids', () => {
    expect(new Set(result.entries.map((e) => e.id)).size).toBe(result.entries.length)
  })

  it('omits note when there is none', () => {
    expect('note' in (byId.get('3000-autumn-n') ?? {})).toBe(false)
  })

  it('is deterministic: same input gives byte-identical JSON and report', () => {
    const again = buildVocab(files, overrides)
    expect(serializeVocab(again.entries)).toBe(serializeVocab(result.entries))
    expect(buildReport(again)).toBe(buildReport(result))
  })

  it('serializes as 2-space JSON with a trailing newline', () => {
    const json = serializeVocab(result.entries)
    expect(json.startsWith('[\n  {\n    "id": ')).toBe(true)
    expect(json.endsWith('}\n]\n')).toBe(true)
  })

  it('collects invalid rows and still returns a result', () => {
    const bad: SourceFile = {
      name: 'bad.csv',
      list: '3000',
      text: `${HEADER}\nok,n.,A1,3000,\nbad,n.,Z9,3000,\n`,
    }
    const out = buildVocab([bad], [])
    expect(out.invalid).toHaveLength(1)
    expect(out.entries).toHaveLength(1)
  })

  it('fails when the row count is not what was expected', () => {
    expect(() => buildVocab([{ ...firstFile, expectedRows: 11 }], [])).toThrow(/expected 11/)
  })

  it('fails on an unknown pos and names the offending row', () => {
    const bad: SourceFile = { name: 'x.csv', list: '3000', text: `${HEADER}\nfoo,wat.,A1,3000,\n` }
    expect(() => buildVocab([bad], [])).toThrow(/x\.csv data row 1 \(word "foo", pos "wat\."\)/)
  })

  it('fails on a stale override', () => {
    expect(() =>
      buildVocab(files, [{ ...firstOverride, match: { list: '5000', word: 'Nope', pos: 'v.' } }]),
    ).toThrow(DataError)
  })
})

describe('buildReport', () => {
  const report = buildReport(buildVocab(files, overrides))

  it('contains the required sections', () => {
    for (const heading of [
      '## Summary',
      '## Entries by list and level',
      '## Entries by part of speech',
      '## Flagged entries',
      '### `duplicate-no-note`',
      '## Cross-list overlaps',
      '## Overrides applied',
      '## Invalid rows',
    ]) {
      expect(report).toContain(heading)
    }
  })

  it('lists the overlap with both levels', () => {
    expect(report).toContain('| autumn | n. | A1 | C1 |')
  })
})
