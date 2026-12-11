// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { HEADER } from './fixtures.ts'
import { DataError } from './errors.ts'
import { parseCsv } from './parse.ts'

const BOM = String.fromCharCode(0xfeff)

describe('parseCsv', () => {
  it('parses quoted fields containing commas ("a, an")', () => {
    const csv = `${HEADER}\n"a, an",indefinite article,A1,3000,\nabandon,v.,B2,3000,\n`
    const { rows, invalid, rowsRead } = parseCsv(csv, '3000')
    expect(invalid).toEqual([])
    expect(rowsRead).toBe(2)
    expect(rows[0]).toMatchObject({ word: 'a, an', pos: 'indefinite article', level: 'A1' })
    expect(rows[1]?.word).toBe('abandon')
  })

  it('handles a BOM, CRLF line endings and surrounding whitespace', () => {
    const csv = `${BOM}${HEADER}\r\n  bank , n. , A1 ,3000, money \r\n`
    const { rows } = parseCsv(csv, '3000')
    expect(rows).toEqual([
      { list: '3000', row: 1, word: 'bank', pos: 'n.', level: 'A1', note: 'money' },
    ])
  })

  it('treats an empty note as undefined', () => {
    const { rows } = parseCsv(`${HEADER}\nbank,n.,A1,3000,\n`, '3000')
    expect(rows[0]?.note).toBeUndefined()
  })

  it('collects invalid levels, wrong lists and empty words instead of throwing', () => {
    const csv = [
      HEADER,
      'good,n.,A1,3000,',
      'badlevel,n.,D9,3000,',
      'wronglist,n.,A1,5000,',
      ',n.,A1,3000,',
    ].join('\n')
    const { rows, invalid, rowsRead } = parseCsv(csv, '3000')
    expect(rows).toHaveLength(1)
    expect(rowsRead).toBe(4)
    expect(invalid.map((row) => [row.row, row.reason])).toEqual([
      [2, expect.stringContaining('invalid level "D9"')],
      [3, expect.stringContaining('does not match file list')],
      [4, 'empty word'],
    ])
  })

  it('throws on an unexpected header', () => {
    expect(() => parseCsv('word,pos\nx,n.\n', '3000')).toThrow(DataError)
  })

  it('throws on malformed rows', () => {
    expect(() => parseCsv(`${HEADER}\nonly,three,fields\n`, '3000')).toThrow(DataError)
  })
})
