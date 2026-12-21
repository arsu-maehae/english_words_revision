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
  ])('refuses %s', (_name, patch) => {
    expect(() => parsePackConfig({ ...ok, ...patch }, 'sample')).toThrow(DataError)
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
