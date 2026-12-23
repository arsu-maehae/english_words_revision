// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { validatePack } from '../../src/lib/packs/validatePack.ts'
import { DataError } from './errors.ts'
import { buildLocalPacks, buildPack, parsePackConfig, type PackConfig } from './localPacks.ts'

const CONFIG: PackConfig = {
  format: 'numbered-csv',
  id: 'sample',
  list: 'sample',
  listLabel: 'Sample',
  idPrefix: 'sample-a',
  source: 'source.csv',
  overrides: 'overrides.json',
  expectedRows: 2,
  deck: { id: 'sample-a', name: 'Sample · C1', levels: ['C1'] },
}
const CSV = [
  'no,word,pos,sense,thai,level,source',
  '1,alpha,verb,FIRST,คำหนึ่ง,C1,Test',
  '2,zigzag past sth,SAMPLE SENSE,,คำสอง,C1,Test',
].join('\n')
const OVERRIDES = [
  {
    match: { no: 2, word: 'zigzag past sth' },
    set: { pos: '', sense: 'SAMPLE SENSE' },
    reason: 'sense typed in the pos column',
  },
]

describe('parsePackConfig', () => {
  const ok = JSON.parse(JSON.stringify(CONFIG)) as Record<string, unknown>

  it('reads a config', () => {
    expect(parsePackConfig(ok, 'sample')).toEqual(CONFIG)
  })

  it.each([
    ['another format', { format: 'xlsx' }],
    ['an id that is not the folder name', { id: 'other' }],
    ['an id with capitals', { id: 'Sample' }],
    ['no list', { list: undefined }],
    ['no id prefix', { idPrefix: '' }],
    ['no source', { source: undefined }],
    ['a bad deck', { deck: { id: 'x', name: 'X', levels: ['Z9'] } }],
    ['rows that are not a number', { expectedRows: '2' }],
    ['levels that are not a list', { deck: { id: 'x', name: 'X', levels: 'C1' } }],
  ])('refuses %s', (_name, patch) => {
    expect(() => parsePackConfig({ ...ok, ...patch }, 'sample')).toThrow(DataError)
  })
})

describe('a pack in the examples format', () => {
  const CONFIG_EX: PackConfig = {
    format: 'numbered-csv-examples',
    id: 'sample',
    list: 'sample',
    listLabel: 'Sample list',
    idPrefix: 'sample-b',
    source: 'source.csv',
    expectedRows: 2,
    deck: { id: 'sample-b', name: 'Sample deck' },
  }
  const CSV_EX = [
    'no,word,pos,meaning_th,example_en,example_th,note,source',
    '1,zorble,verb,คำหนึ่ง,They zorbled all afternoon.,พวกเขากลิ้งทั้งบ่าย,a hint,Own list',
    '2,blue frond,noun,คำสอง,A blue frond fell on the path.,ใบไม้สีฟ้าตกบนทาง,,Own list',
  ].join('\n')

  it('reads the config, with a deck that has no levels', () => {
    const json = JSON.parse(JSON.stringify(CONFIG_EX)) as Record<string, unknown>
    expect(parsePackConfig(json, 'sample')).toEqual(CONFIG_EX)
    expect(parsePackConfig({ ...json, format: 'numbered-csv' }, 'sample').format).toBe(
      'numbered-csv',
    )
  })

  it('builds a pack the app accepts: the deck is the whole list, no entry has a level', () => {
    const { pack, report } = buildPack(CONFIG_EX, {
      source: CSV_EX,
      overrides: [
        { match: { no: 2, word: 'blue frond' }, set: { pos: '' }, reason: 'a multi-word entry' },
      ],
    })
    const checked = validatePack(JSON.parse(JSON.stringify(pack)))
    expect(checked.decks).toEqual([
      { id: 'sample-b', name: 'Sample deck', filter: { list: 'sample' } },
    ])
    expect(checked.listLabel).toBe('Sample list')
    expect(
      checked.vocab.map((entry) => [entry.id, entry.pos, entry.level, entry.reviewNote]),
    ).toEqual([
      ['sample-b-0001', ['verb'], undefined, 'a hint'],
      ['sample-b-0002', ['phrase'], undefined, undefined],
    ])
    expect(checked.translations['sample-b-0002']).toMatchObject({
      exampleEn: 'A blue frond fell on the path.',
      exampleMark: 'blue frond',
    })
    expect(report).toContain('Data pack: sample')
  })

  it('fails when the number of rows is not the one promised', () => {
    expect(() => buildPack({ ...CONFIG_EX, expectedRows: 9 }, { source: CSV_EX })).toThrow(
      /expected 9 data rows but found 2/,
    )
  })
})

describe('a pack in the idioms format', () => {
  const CONFIG_ID: PackConfig = {
    format: 'numbered-csv-idioms',
    id: 'sample',
    list: 'sample',
    listLabel: 'Sample idioms',
    idPrefix: 'sample-c',
    source: 'source.csv',
    expectedRows: 2,
    deck: { id: 'sample-c', name: 'Sample idioms' },
  }
  const CSV_ID = [
    'no,idiom,pos,meaning_en,meaning_th,example_en,example_th,note',
    '1,zig sb zag,phrase,to turn left then right,คำหนึ่ง,They zigged him and zagged again.,ประโยคหนึ่ง,',
    '2,plonk,verb,to drop with a thud,คำสอง,She plonked the bag down.,ประโยคสอง,a hint',
  ].join('\n')

  it('builds a pack with the meaning as the sense and the mark found in the sentence', () => {
    const { pack } = buildPack(CONFIG_ID, { source: CSV_ID })
    const checked = validatePack(JSON.parse(JSON.stringify(pack)))
    expect(checked.decks).toEqual([
      { id: 'sample-c', name: 'Sample idioms', filter: { list: 'sample' } },
    ])
    expect(
      checked.vocab.map((entry) => [entry.id, entry.sense, entry.level, entry.speech]),
    ).toEqual([
      ['sample-c-0001', 'to turn left then right', undefined, 'zig somebody zag'],
      ['sample-c-0002', 'to drop with a thud', undefined, undefined],
    ])
    expect(checked.translations['sample-c-0001']?.exampleMark).toBe('zigged ... zagged')
    expect(checked.translations['sample-c-0002']?.exampleMark).toBe('plonked')
  })

  it('fails when a sentence does not use the idiom', () => {
    const bad = CSV_ID.replace('She plonked the bag down.', 'She dropped the bag down.')
    expect(() => buildPack(CONFIG_ID, { source: bad })).toThrow(/does not use "plonk"/)
  })
})

describe('buildPack', () => {
  it('builds a pack the app accepts, with the corrections, the Thai and the deck', () => {
    const { pack, report } = buildPack(CONFIG, { source: CSV, overrides: OVERRIDES })
    expect(validatePack(JSON.parse(JSON.stringify(pack))).vocab).toHaveLength(2)
    expect(pack.vocab.map((entry) => [entry.id, entry.pos, entry.sense])).toEqual([
      ['sample-a-0001', ['verb'], 'FIRST'],
      ['sample-a-0002', ['phrase'], 'SAMPLE SENSE'],
    ])
    expect(pack.translations['sample-a-0002']).toEqual({ thai: 'คำสอง', verified: false })
    expect(pack.decks).toEqual([
      { id: 'sample-a', name: 'Sample · C1', filter: { list: 'sample', levels: ['C1'] } },
    ])
    expect(report).toContain('sense typed in the pos column')
  })

  it('fails on a row it cannot read, saying which', () => {
    expect(() => buildPack(CONFIG, { source: CSV })).toThrow(
      /invalid row.*row 2.*unknown part of speech/,
    )
  })

  it('puts each example beside its Thai', () => {
    const examples = {
      'sample-a-0002': {
        exampleEn: 'We zigzagged past the gate.',
        exampleTh: 'ประโยค',
        exampleMark: 'zigzagged past',
      },
    }
    const { pack } = buildPack(CONFIG, { source: CSV, overrides: OVERRIDES, examples })
    expect(pack.translations['sample-a-0002']).toEqual({
      thai: 'คำสอง',
      verified: false,
      ...examples['sample-a-0002'],
    })
    expect(pack.translations['sample-a-0001']).toEqual({ thai: 'คำหนึ่ง', verified: false })
  })

  it.each([
    ['an unknown id', { 'sample-a-0009': { exampleEn: 'A.' } }, /not in the pack/],
    ['a changed Thai meaning', { 'sample-a-0001': { thai: 'x' } }, /bad "thai"/],
    [
      'a span that is not in the sentence',
      { 'sample-a-0001': { exampleEn: 'An alpha.', exampleMark: 'beta' } },
      /is not in its example/,
    ],
    ['a list', [], /keyed by id/],
  ])('refuses examples with %s', (_name, examples, message) => {
    expect(() => buildPack(CONFIG, { source: CSV, overrides: OVERRIDES, examples })).toThrow(
      message,
    )
  })

  it('fails when the number of rows is not the one promised', () => {
    expect(() =>
      buildPack({ ...CONFIG, expectedRows: 5 }, { source: CSV, overrides: OVERRIDES }),
    ).toThrow(/expected 5 data rows but found 2/)
  })
})

describe('buildLocalPacks', () => {
  let root: string
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'packs-'))
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  const addPack = () => {
    write('data/local/sample/pack.json', JSON.stringify(CONFIG))
    write('data/local/sample/source.csv', CSV)
    write('data/local/sample/overrides.json', JSON.stringify(OVERRIDES))
  }

  it('does nothing, and writes nothing, when there is no data/local', () => {
    expect(buildLocalPacks(root)).toEqual([])
    expect(existsSync(path.join(root, 'src'))).toBe(false)
    expect(existsSync(path.join(root, 'data', 'reports'))).toBe(false)
  })

  it('does nothing for an empty data/local, or a folder without a pack.json', () => {
    mkdirSync(path.join(root, 'data/local/stray'), { recursive: true })
    expect(buildLocalPacks(root)).toEqual([])
    expect(existsSync(path.join(root, 'src'))).toBe(false)
  })

  it('writes the pack under src/data/local and its report under data/reports/local', () => {
    addPack()
    expect(buildLocalPacks(root)).toEqual([{ id: 'sample', entries: 2 }])
    const file = path.join(root, 'src/data/local/sample/pack.json')
    expect(validatePack(JSON.parse(readFileSync(file, 'utf8'))).id).toBe('sample')
    expect(existsSync(path.join(root, 'data/reports/local/sample.md'))).toBe(true)
  })

  it('gives the same bytes every time', () => {
    addPack()
    buildLocalPacks(root)
    const file = path.join(root, 'src/data/local/sample/pack.json')
    const first = readFileSync(file, 'utf8')
    buildLocalPacks(root)
    expect(readFileSync(file, 'utf8')).toBe(first)
  })

  it('fails when two packs claim the same deck id', () => {
    addPack()
    const second = { ...CONFIG, id: 'second', list: 'second', idPrefix: 'second-a' }
    write('data/local/second/pack.json', JSON.stringify(second))
    write('data/local/second/source.csv', CSV)
    write('data/local/second/overrides.json', JSON.stringify(OVERRIDES))
    expect(() => buildLocalPacks(root)).toThrow(/deck id/)
  })
})
