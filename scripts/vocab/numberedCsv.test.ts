// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { DataError } from './errors.ts'
import {
  applyNumberedOverrides,
  buildNumberedCsv,
  buildNumberedReport,
  numberedId,
  numberedPos,
  parseNumberedCsv,
  parseNumberedOverrides,
  type NumberedCsvOptions,
  type NumberedOverride,
} from './numberedCsv.ts'

/** The byte order mark that spreadsheet exports start with. */
const BOM = String.fromCharCode(0xfeff)
const HEADER = 'no,word,pos,sense,thai,level,source'
const csv = (...rows: string[]) => `${BOM}${[HEADER, ...rows].join('\n')}\n`
const SOURCE = 'Test source'
const row = (no: number, word: string, pos = 'noun', sense = '', thai = 'คำ', level = 'C1') =>
  `${String(no)},${word},${pos},${sense},${thai},${level},${SOURCE}`

const OPTIONS: NumberedCsvOptions = { fileName: 'sample.csv', list: 'sample', idPrefix: 'sample-a' }
const build = (text: string, overrides: readonly NumberedOverride[] = []) =>
  buildNumberedCsv(text, overrides, OPTIONS)

describe('numberedId', () => {
  it('comes from the prefix and the number, not the word', () => {
    expect(numberedId('sample-a', 1)).toBe('sample-a-0001')
    expect(numberedId('sample-a', 1000)).toBe('sample-a-1000')
    expect(numberedId('sample-a', 12345)).toBe('sample-a-12345')
  })

  it('stays the same when the word is corrected or the file is reordered', () => {
    const before = build(csv(row(1, 'alpha'), row(2, 'beta')))
    const after = build(csv(row(2, 'beta'), row(1, 'alphaa')))
    expect(before.entries.map((entry) => entry.id)).toEqual(['sample-a-0001', 'sample-a-0002'])
    expect(after.entries.map((entry) => entry.id)).toEqual(['sample-a-0001', 'sample-a-0002'])
  })

  it('numbers two senses of one word apart', () => {
    const built = build(csv(row(20, 'gamma', 'verb', 'FIRST'), row(21, 'gamma', 'verb', 'SECOND')))
    expect(built.entries.map((entry) => [entry.id, entry.word, entry.sense])).toEqual([
      ['sample-a-0020', 'gamma', 'FIRST'],
      ['sample-a-0021', 'gamma', 'SECOND'],
    ])
  })
})

describe('parseNumberedCsv', () => {
  it('reads the rows, with or without a BOM, and keeps quoted commas together', () => {
    const text = csv(row(1, 'alpha', 'verb', 'FIRST', '"คำหนึ่ง, คำสอง"'))
    const parsed = parseNumberedCsv(text, 'sample.csv')
    expect(parsed.invalid).toEqual([])
    expect(parsed.rows[0]).toMatchObject({ no: 1, word: 'alpha', thai: 'คำหนึ่ง, คำสอง' })
    expect(parseNumberedCsv(text.slice(1), 'sample.csv').rows).toHaveLength(1)
  })

  it('reports bad rows instead of dropping them', () => {
    const parsed = parseNumberedCsv(
      csv(
        row(1, 'ok'),
        row(1, 'again'),
        row(0, 'zero'),
        row(3, ''),
        row(4, 'lvl', 'noun', '', 'คำ', 'D9'),
        row(5, 'nothai', 'noun', '', 'abc'),
        row(6, 'nothai2', 'noun', '', ''),
      ),
      'sample.csv',
    )
    expect(parsed.rows.map((r) => r.no)).toEqual([1])
    expect(parsed.invalid.map((r) => r.reason)).toEqual([
      '"no" 1 appears twice',
      '"no" is not a positive whole number: "0"',
      'empty word',
      'invalid level "D9" (expected A1/A2/B1/B2/C1)',
      'thai has no Thai characters',
      'empty thai',
    ])
    expect(parsed.rowsRead).toBe(7)
  })

  it('refuses a file with another header', () => {
    expect(() => parseNumberedCsv('word,thai\nalpha,คำ\n', 'sample.csv')).toThrow(DataError)
  })
})

describe('numberedPos', () => {
  it('maps the full names, several at once', () => {
    expect(numberedPos('noun', 'cat')).toEqual(['noun'])
    expect(numberedPos('adverb, preposition', 'alongside')).toEqual(['adverb', 'preposition'])
  })

  it('calls a multi-word entry with no part of speech a phrase', () => {
    expect(numberedPos('', 'zigzag past the gate')).toEqual(['phrase'])
  })

  it('does not guess for a single word, or for text that is no part of speech', () => {
    expect(numberedPos('', 'zigzag')).toEqual({
      problem: 'a single word with no part of speech (add an override)',
    })
    expect(numberedPos('SAMPLE SENSE', 'zigzag past sth')).toEqual({
      problem: 'unknown part of speech "sample sense"',
    })
  })
})

describe('overrides', () => {
  const override: NumberedOverride = {
    match: { no: 2, word: 'zigzag past sth' },
    set: { pos: '', sense: 'SAMPLE SENSE' },
    reason: 'sense typed in the pos column',
  }
  const text = csv(row(1, 'alpha', 'verb'), row(2, 'zigzag past sth', 'SAMPLE SENSE'))

  it('moves a sense out of the pos column, and the report says so', () => {
    const built = build(text, [override])
    expect(built.invalid).toEqual([])
    expect(built.entries[1]).toMatchObject({
      id: 'sample-a-0002',
      pos: ['phrase'],
      posRaw: '',
      sense: 'SAMPLE SENSE',
    })
    expect(buildNumberedReport(built, { ...OPTIONS, title: 'sample' })).toContain(
      'sense typed in the pos column',
    )
  })

  it('without it the bad row is reported, not guessed', () => {
    const built = build(text)
    expect(built.entries.map((entry) => entry.id)).toEqual(['sample-a-0001'])
    expect(built.invalid[0]?.reason).toBe('unknown part of speech "sample sense"')
    expect(built.invalid[0]?.list).toBe('sample')
  })

  it('fails the build when it matches no row, or the word differs, or it changes nothing', () => {
    const rows = parseNumberedCsv(text, 'sample.csv').rows
    expect(() =>
      applyNumberedOverrides(rows, [{ ...override, match: { no: 9, word: 'x' } }]),
    ).toThrow(/matches no row/)
    expect(() =>
      applyNumberedOverrides(rows, [{ ...override, match: { no: 2, word: 'zigzag past' } }]),
    ).toThrow(/matches no row/)
    expect(() =>
      applyNumberedOverrides(rows, [{ ...override, set: { pos: 'SAMPLE SENSE' } }]),
    ).toThrow(/changes nothing/)
  })

  it('must have a reason, a number and only pos or sense to change', () => {
    const ok = { match: { no: 1, word: 'a' }, set: { pos: 'noun' }, reason: 'because' }
    expect(parseNumberedOverrides([ok])).toHaveLength(1)
    expect(() => parseNumberedOverrides([{ ...ok, reason: ' ' }])).toThrow(/reason/)
    expect(() => parseNumberedOverrides([{ ...ok, match: { no: '1', word: 'a' } }])).toThrow(/"no"/)
    expect(() => parseNumberedOverrides([{ ...ok, set: { thai: 'x' } }])).toThrow(/only change/)
    expect(() => parseNumberedOverrides({})).toThrow(/list/)
  })
})

describe('generated forms', () => {
  const template = 'zig off sth or zig sth off'
  const text = csv(row(1, template, ''), row(2, 'alpha'))
  const fix = (set: NumberedOverride['set']): NumberedOverride => ({
    match: { no: 1, word: template },
    set,
    reason: 'because',
  })

  it('adds them only where they differ from the source word, which stays', () => {
    const built = build(text)
    expect(built.entries[0]).toMatchObject({
      word: template,
      display: 'zig off sth',
      also: ['zig sth off'],
      speech: 'zig off something',
    })
    expect(built.entries[1]).not.toHaveProperty('display')
    expect(built.entries[1]).not.toHaveProperty('speech')
    expect(built.entries[1]).not.toHaveProperty('also')
  })

  it('lets an override replace one, and keeps the id', () => {
    const built = build(text, [fix({ speech: 'zig it off' })])
    expect(built.entries[0]).toMatchObject({ id: 'sample-a-0001', speech: 'zig it off' })
    expect(build(text, [fix({ display: 'zig sth off' })]).entries[0]).toMatchObject({
      display: 'zig sth off',
      speech: 'zig something off',
    })
    expect(build(text, [fix({ also: [] })]).entries[0]).not.toHaveProperty('also')
  })

  it('fails on an override the rules already satisfy, or with the wrong type', () => {
    expect(() => build(text, [fix({ speech: 'zig off something' })])).toThrow(/changes nothing/)
    const raw = (set: unknown) => ({ match: { no: 1, word: 'a' }, set, reason: 'because' })
    expect(() => parseNumberedOverrides([raw({ also: 'x' })])).toThrow(/wrong type/)
    expect(() => parseNumberedOverrides([raw({ speech: '' })])).toThrow(/wrong type/)
  })
})

describe('buildNumberedCsv', () => {
  it('keeps the sense as its own field, only when there is one', () => {
    const built = build(csv(row(1, 'alpha', 'verb', 'FIRST'), row(2, 'beta', 'adjective')))
    expect(built.entries[0]).toEqual({
      id: 'sample-a-0001',
      word: 'alpha',
      pos: ['verb'],
      posRaw: 'verb',
      level: 'C1',
      list: 'sample',
      sense: 'FIRST',
      flags: [],
    })
    expect(built.entries[1]).not.toHaveProperty('sense')
    expect(built.entries[1]).not.toHaveProperty('note')
  })

  it('takes the Thai from the file, never as verified', () => {
    expect(build(csv(row(1, 'alpha', 'verb', '', 'คำหนึ่ง'))).translations).toEqual({
      'sample-a-0001': { thai: 'คำหนึ่ง', verified: false },
    })
  })

  it('records the source', () => {
    expect(build(csv(row(1, 'a'))).sources).toEqual([SOURCE])
  })
})

describe('the examples layout', () => {
  const HEADER_EX = 'no,word,pos,meaning_th,example_en,example_th,note,source'
  const exRow = (
    no: number,
    word: string,
    {
      pos = 'noun',
      thai = 'คำ',
      en = `The ${word} was seen by all of us.`,
      th = 'ประโยคตัวอย่าง',
      note = '',
    } = {},
  ) => `${String(no)},${word},${pos},${thai},${en},${th},${note},${SOURCE}`
  const exCsv = (...rows: string[]) => `${BOM}${[HEADER_EX, ...rows].join('\r\n')}\r\n`
  const EX_OPTIONS: NumberedCsvOptions = { ...OPTIONS, idPrefix: 'sample-b', layout: 'examples' }
  const buildEx = (text: string, overrides: readonly NumberedOverride[] = []) =>
    buildNumberedCsv(text, overrides, EX_OPTIONS)

  it('builds entries with no level and no sense, ids from the number', () => {
    const built = buildEx(exCsv(exRow(7, 'zorble'), exRow(8, 'plonk', { pos: 'verb' })))
    expect(built.invalid).toEqual([])
    expect(built.entries).toEqual([
      {
        id: 'sample-b-0007',
        word: 'zorble',
        pos: ['noun'],
        posRaw: 'noun',
        list: 'sample',
        flags: [],
      },
      {
        id: 'sample-b-0008',
        word: 'plonk',
        pos: ['verb'],
        posRaw: 'verb',
        list: 'sample',
        flags: [],
      },
    ])
    expect(built.entries[0]).not.toHaveProperty('level')
    expect(built.entries[0]).not.toHaveProperty('sense')
  })

  it('takes the Thai meaning and the example from the file, and finds the mark', () => {
    const built = buildEx(
      exCsv(
        exRow(1, 'zorble', {
          thai: 'ความหมาย',
          en: 'They zorbled all afternoon.',
          th: 'พวกเขากลิ้งทั้งบ่าย',
        }),
      ),
    )
    expect(built.translations['sample-b-0001']).toEqual({
      thai: 'ความหมาย',
      verified: false,
      exampleEn: 'They zorbled all afternoon.',
      exampleTh: 'พวกเขากลิ้งทั้งบ่าย',
      exampleMark: 'zorbled',
    })
  })

  it('keeps the note as a review note, apart from the sense', () => {
    const built = buildEx(
      exCsv(exRow(1, 'zorble', { note: 'could also be a verb' }), exRow(2, 'plonk')),
    )
    expect(built.entries[0]).toMatchObject({ reviewNote: 'could also be a verb' })
    expect(built.entries[0]).not.toHaveProperty('note')
    expect(built.entries[1]).not.toHaveProperty('reviewNote')
  })

  it('leaves out a note that is a spreadsheet error, and says so', () => {
    const built = buildEx(
      exCsv(exRow(4, 'zorble', { note: '#NAME?' }), exRow(5, 'plonk', { note: '#REF!' })),
    )
    expect(built.entries.map((entry) => entry.reviewNote)).toEqual([undefined, undefined])
    expect(built.ignored).toEqual([
      {
        no: 4,
        word: 'zorble',
        column: 'note',
        value: '#NAME?',
        why: 'a spreadsheet error, not a note',
      },
      {
        no: 5,
        word: 'plonk',
        column: 'note',
        value: '#REF!',
        why: 'a spreadsheet error, not a note',
      },
    ])
    const report = buildNumberedReport(built, { ...EX_OPTIONS, title: 'sample' })
    expect(report).toContain('## Cells left out (2)')
    expect(report).toContain('#NAME?')
  })

  it('makes a multi-word entry a phrase when an override empties its part of speech', () => {
    const word = 'blue frond'
    const override: NumberedOverride = {
      match: { no: 3, word },
      set: { pos: '' },
      reason: 'a multi-word entry',
    }
    const built = buildEx(exCsv(exRow(3, word, { en: 'A blue frond fell on the path.' })), [
      override,
    ])
    expect(built.entries[0]?.pos).toEqual(['phrase'])
    expect(built.translations['sample-b-0003']?.exampleMark).toBe('blue frond')
  })

  it.each([
    [
      'a word that appears twice, in any case',
      [exRow(1, 'zorble'), exRow(2, 'Zorble')],
      'is also no 1',
    ],
    ['no example', [exRow(1, 'zorble', { en: '' })], 'empty example_en'],
    ['no Thai example', [exRow(1, 'zorble', { th: '' })], 'empty example_th'],
    [
      'a Thai example without Thai',
      [exRow(1, 'zorble', { th: 'sentence' })],
      'example_th has no Thai',
    ],
    ['no Thai meaning', [exRow(1, 'zorble', { thai: '' })], 'empty meaning_th'],
    [
      'a Thai meaning without Thai',
      [exRow(1, 'zorble', { thai: 'meaning' })],
      'meaning_th has no Thai',
    ],
    ['no part of speech', [exRow(1, 'zorble', { pos: '' })], 'empty pos'],
    [
      'an unknown part of speech',
      [exRow(1, 'zorble', { pos: 'thingy' })],
      'unknown part of speech',
    ],
    [
      'an example that does not use the word',
      [exRow(1, 'zorble', { en: 'Nothing about it here.' })],
      'the example does not use "zorble"',
    ],
  ])('reports %s as an invalid row', (_name, rows, reason) => {
    const built = buildEx(exCsv(...rows))
    expect(built.invalid.map((entry) => entry.reason).join('; ')).toContain(reason)
    expect(built.invalid.every((entry) => entry.list === 'sample')).toBe(true)
  })

  it('refuses the other layout’s header, both ways', () => {
    expect(() => parseNumberedCsv(csv(row(1, 'alpha')), 'x.csv', 'examples')).toThrow(
      /Unexpected header/,
    )
    expect(() => parseNumberedCsv(exCsv(exRow(1, 'zorble')), 'x.csv')).toThrow(/Unexpected header/)
  })

  it('lets an override give the mark, and fails one the rules already give', () => {
    const base = exRow(1, 'zorble', { en: 'They zorbled all afternoon.' })
    const give = (exampleMark: string): NumberedOverride => ({
      match: { no: 1, word: 'zorble' },
      set: { exampleMark },
      reason: 'because',
    })
    expect(
      buildEx(exCsv(base), [give('all afternoon')]).translations['sample-b-0001'],
    ).toMatchObject({
      exampleMark: 'all afternoon',
    })
    expect(() => buildEx(exCsv(base), [give('zorbled')])).toThrow(/changes nothing/)
    // A mark that is not in the sentence is an invalid row, not a stored lie.
    expect(buildEx(exCsv(base), [give('elsewhere')]).invalid[0]?.reason).toContain(
      'highlighted span',
    )
    const raw = (set: unknown) => ({ match: { no: 1, word: 'a' }, set, reason: 'because' })
    expect(() => parseNumberedOverrides([raw({ exampleMark: '' })])).toThrow(/wrong type/)
  })

  it('leaves the classic layout as it was: a level is required there', () => {
    const built = build(csv(row(1, 'alpha', 'verb', '', 'คำ', '')))
    expect(built.invalid[0]?.reason).toContain('invalid level')
    expect(build(csv(row(1, 'alpha'))).entries[0]).toMatchObject({ level: 'C1' })
  })
})

describe('the idioms layout', () => {
  const HEADER_ID = 'no,idiom,pos,meaning_en,meaning_th,example_en,example_th,note'
  const idRow = (
    no: number,
    idiom: string,
    {
      pos = 'phrase',
      men = 'a made-up meaning',
      thai = 'คำ',
      en = `They ${idiom} again today.`,
      th = 'ประโยคตัวอย่าง',
      note = '',
    } = {},
  ) => `${String(no)},${idiom},${pos},${men},${thai},${en},${th},${note}`
  const idCsv = (...rows: string[]) => `${BOM}${[HEADER_ID, ...rows].join('\r\n')}\r\n`
  const ID_OPTIONS: NumberedCsvOptions = { ...OPTIONS, idPrefix: 'sample-c', layout: 'idioms' }
  const buildId = (text: string) => buildNumberedCsv(text, [], ID_OPTIONS)

  it('keeps the made-up meaning as the sense, with no source and no level', () => {
    const built = buildId(idCsv(idRow(3, 'zig zag', { men: 'to go left and then right' })))
    expect(built.invalid).toEqual([])
    expect(built.entries).toEqual([
      {
        id: 'sample-c-0003',
        word: 'zig zag',
        pos: ['phrase'],
        posRaw: 'phrase',
        list: 'sample',
        sense: 'to go left and then right',
        flags: [],
      },
    ])
    expect(buildNumberedReport(built, { ...ID_OPTIONS, title: 'sample' })).not.toContain('Source:')
  })

  it('takes the part of speech of a single word, and refuses "phrase" for one', () => {
    const built = buildId(
      idCsv(idRow(1, 'zork', { pos: 'noun' }), idRow(2, 'plonk', { pos: 'phrase' })),
    )
    expect(built.entries.map((entry) => entry.pos)).toEqual([['noun']])
    expect(built.invalid.map((problem) => problem.reason)).toEqual([
      expect.stringContaining('"phrase" on a single word'),
    ])
  })

  it('refuses a row with no meaning_en', () => {
    const built = buildId(idCsv(idRow(1, 'zig zag', { men: '' })))
    expect(built.entries).toEqual([])
    expect(built.invalid[0]?.reason).toBe('empty meaning_en')
  })

  it('refuses the examples header, which has no meaning_en and no idiom column', () => {
    expect(() =>
      buildId(`${BOM}no,word,pos,meaning_th,example_en,example_th,note,source\r\n`),
    ).toThrow(DataError)
  })
})
