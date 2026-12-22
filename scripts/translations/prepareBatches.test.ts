// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../src/lib/vocab/testFixtures.ts'
import { batchName, prepareBatches } from './prepareBatches.ts'

const entry = (
  word: string,
  list: '3000' | '5000',
  level: 'A1' | 'A2' | 'B2' | 'C1',
  note?: string,
) =>
  makeEntry({
    word,
    list,
    level,
    id: `${list}-${word}-${level}`,
    ...(note === undefined ? {} : { note }),
  })

describe('prepareBatches', () => {
  const vocab = [
    entry('zebra', '3000', 'A1'),
    entry('apple', '5000', 'C1'),
    entry('banana', '3000', 'A2'),
    entry('apple', '3000', 'A1', 'fruit'),
    entry('Zoo', '3000', 'A1'),
    entry('résumé', '3000', 'A1'),
    entry('cat', '5000', 'B2'),
  ]

  it('orders list 3000 before 5000, then level A1 -> C1, then word', () => {
    const [batch] = prepareBatches(vocab, 100)
    expect(batch?.entries.map((e) => `${e.list} ${e.level ?? ''} ${e.word}`)).toEqual([
      '3000 A1 apple',
      '3000 A1 résumé',
      '3000 A1 zebra',
      '3000 A1 Zoo',
      '3000 A2 banana',
      '5000 B2 cat',
      '5000 C1 apple',
    ])
  })

  it('splits into zero-padded batches of the given size, the last one shorter', () => {
    const batches = prepareBatches(vocab, 3)
    expect(batches.map((b) => [b.batch, b.entries.length])).toEqual([
      ['001', 3],
      ['002', 3],
      ['003', 1],
    ])
  })

  it('defaults to 100 entries per batch', () => {
    const many = Array.from({ length: 250 }, (_, i) =>
      makeEntry({ word: `w${String(i).padStart(3, '0')}`, id: `3000-w${String(i)}-n` }),
    )
    expect(prepareBatches(many).map((b) => b.entries.length)).toEqual([100, 100, 50])
  })

  it('keeps only the fields a translator needs, and omits an absent note', () => {
    const [batch] = prepareBatches([
      entry('apple', '3000', 'A1', 'fruit'),
      entry('cat', '3000', 'A1'),
    ])
    expect(Object.keys(batch?.entries[0] ?? {})).toEqual([
      'id',
      'word',
      'pos',
      'posRaw',
      'level',
      'list',
      'note',
    ])
    expect(Object.keys(batch?.entries[1] ?? {})).toEqual([
      'id',
      'word',
      'pos',
      'posRaw',
      'level',
      'list',
    ])
  })

  it('is deterministic: input order does not matter and the input is not mutated', () => {
    const before = vocab.map((e) => e.id)
    const a = prepareBatches(vocab, 3)
    const b = prepareBatches([...vocab].reverse(), 3)
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    expect(vocab.map((e) => e.id)).toEqual(before)
  })

  it('breaks ties on id, so identical words are ordered stably', () => {
    const twins = [
      makeEntry({ word: 'tear', id: '3000-tear-n-b' }),
      makeEntry({ word: 'tear', id: '3000-tear-n-a' }),
    ]
    expect(prepareBatches(twins)[0]?.entries.map((e) => e.id)).toEqual([
      '3000-tear-n-a',
      '3000-tear-n-b',
    ])
  })

  it('returns no batches for an empty vocabulary', () => {
    expect(prepareBatches([])).toEqual([])
  })

  it('pads batch numbers to three digits', () => {
    expect([batchName(1), batchName(60), batchName(123)]).toEqual(['001', '060', '123'])
  })
})
