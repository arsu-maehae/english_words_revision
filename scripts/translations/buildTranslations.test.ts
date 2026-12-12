// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../src/lib/vocab/testFixtures.ts'
import { buildTranslations, serializeTranslations } from './buildTranslations.ts'
import type { RawBatchFile } from './types.ts'

// Four words, batch size 2: batch 001 = apple, bank; batch 002 = cat, dog.
const vocab = ['apple', 'bank', 'cat', 'dog'].map((word) =>
  makeEntry({ word, id: `3000-${word}-n` }),
)
const BATCH_SIZE = 2

const good = (word: string, extra: Record<string, unknown> = {}) => ({
  thai: 'คำศัพท์',
  exampleEn: `I like the ${word}.`,
  exampleTh: 'ฉันชอบมัน',
  verified: false,
  ...extra,
})

function batch(
  name: string,
  entries: Record<string, unknown>,
  uncertain: string[] = [],
): RawBatchFile {
  return { fileName: `batch-${name}.json`, json: { batch: name, entries, uncertain } }
}

const run = (files: RawBatchFile[]) => buildTranslations(files, vocab, BATCH_SIZE)
const codes = (files: RawBatchFile[]) => run(files).errors.map((e) => e.code)
const flagCodes = (files: RawBatchFile[]) => run(files).flags.map((f) => f.code)

describe('buildTranslations: a clean build', () => {
  const files = [
    batch('001', { '3000-apple-n': good('apple'), '3000-bank-n': good('bank') }),
    batch('002', { '3000-cat-n': good('cat') }),
  ]

  it('merges every batch with no errors', () => {
    const out = run(files)
    expect(out.errors).toEqual([])
    expect(Object.keys(out.translations)).toEqual(['3000-apple-n', '3000-bank-n', '3000-cat-n'])
    expect(out.translations['3000-cat-n']).toEqual({
      thai: 'คำศัพท์',
      exampleEn: 'I like the cat.',
      exampleTh: 'ฉันชอบมัน',
      verified: false,
    })
  })

  it('reports coverage, done batches and missing batches', () => {
    const out = run(files.slice(0, 1))
    expect(out.expectedBatches).toEqual(['001', '002'])
    expect(out.doneBatches).toEqual(['001'])
    expect(out.missingBatches).toEqual(['002'])
    expect(out.coverage).toEqual([{ list: '3000', level: 'A1', translated: 2, total: 4 }])
  })

  it('has no flags for good entries', () => {
    expect(run(files).flags.map((f) => f.code)).toEqual(['incomplete-batch'])
  })
})

describe('buildTranslations: failures', () => {
  it('fails on an unknown word id', () => {
    expect(codes([batch('001', { '3000-nope-n': good('nope') })])).toContain('unknown-word-id')
  })

  it('fails on a word id that appears in two batches', () => {
    const out = run([
      batch('001', { '3000-apple-n': good('apple') }),
      batch('002', { '3000-apple-n': good('apple') }),
    ])
    expect(out.errors).toEqual([
      expect.objectContaining({ code: 'duplicate-word-id', batch: '002', wordId: '3000-apple-n' }),
    ])
    expect(out.errors[0]?.message).toContain('also in batch 001')
  })

  it.each([
    ['empty thai', { thai: '' }, 'empty-thai'],
    ['blank thai', { thai: '   ' }, 'empty-thai'],
    ['missing thai', { thai: undefined }, 'empty-thai'],
    ['non-string thai', { thai: 5 }, 'empty-thai'],
    ['thai with no Thai characters', { thai: 'bank' }, 'thai-no-thai-characters'],
    [
      'exampleTh with no Thai characters',
      { exampleTh: 'I like it' },
      'example-th-no-thai-characters',
    ],
    ['verified missing', { verified: undefined }, 'verified-not-boolean'],
    ['verified as a string', { verified: 'false' }, 'verified-not-boolean'],
    ['verified as a number', { verified: 1 }, 'verified-not-boolean'],
    [
      'exampleEn over 15 words',
      { exampleEn: 'apple ' + 'word '.repeat(15) },
      'example-en-too-long',
    ],
    ['a non-string exampleEn', { exampleEn: 7 }, 'invalid-entry'],
  ])('fails on %s', (_name, change, code) => {
    const files = [batch('001', { '3000-apple-n': good('apple', change) })]
    const out = run(files)
    expect(out.errors.map((e) => e.code)).toContain(code)
    expect(out.translations).toEqual({})
  })

  it('accepts verified: true and keeps it in the output', () => {
    const out = run([batch('001', { '3000-apple-n': good('apple', { verified: true }) })])
    expect(out.errors).toEqual([])
    expect(out.translations['3000-apple-n']?.verified).toBe(true)
  })

  it('allows an exampleEn of exactly 15 words', () => {
    const fifteen = 'apple ' + 'word '.repeat(14).trim()
    expect(fifteen.split(' ')).toHaveLength(15)
    expect(
      codes([batch('001', { '3000-apple-n': good('apple', { exampleEn: fifteen }) })]),
    ).toEqual([])
  })

  it('fails on a non-object entry', () => {
    expect(codes([batch('001', { '3000-apple-n': 'ธนาคาร' })])).toEqual(['invalid-entry'])
  })

  it('fails on a malformed batch file, a bad file name or a name mismatch', () => {
    expect(codes([{ fileName: 'batch-001.json', json: { batch: '001' } }])).toEqual([
      'invalid-batch',
    ])
    expect(codes([{ fileName: 'batch-001.json', json: [] }])).toEqual(['invalid-batch'])
    expect(codes([{ fileName: 'notes.json', json: {} }])).toEqual(['invalid-batch'])
    expect(codes([batch('001', {}), { ...batch('002', {}), fileName: 'batch-003.json' }])).toEqual([
      'batch-name-mismatch',
    ])
  })

  it('reports every problem, not just the first', () => {
    const out = run([
      batch('001', {
        '3000-apple-n': good('apple', { thai: '' }),
        '3000-bank-n': good('bank', { verified: 'yes' }),
        '3000-zzz-n': good('zzz'),
      }),
    ])
    expect(out.errors.map((e) => e.code).sort()).toEqual([
      'empty-thai',
      'unknown-word-id',
      'verified-not-boolean',
    ])
  })

  it('names the batch and word in each error', () => {
    const [error] = run([batch('002', { '3000-cat-n': good('cat', { thai: '' }) })]).errors
    expect(error).toMatchObject({ code: 'empty-thai', batch: '002', wordId: '3000-cat-n' })
  })
})

describe('buildTranslations: flags (reported, never failing)', () => {
  it('flags an example that does not contain the word', () => {
    const files = [batch('001', { '3000-apple-n': good('apple', { exampleEn: 'I like fruit.' }) })]
    const out = run(files)
    expect(out.errors).toEqual([])
    expect(out.flags).toContainEqual({
      code: 'example-missing-word',
      batch: '001',
      wordId: '3000-apple-n',
      detail: 'I like fruit.',
    })
    expect(Object.keys(out.translations)).toEqual(['3000-apple-n'])
  })

  it('accepts an obvious inflection in the example', () => {
    const files = [
      batch('001', { '3000-bank-n': good('bank', { exampleEn: 'Banks open at nine.' }) }),
    ]
    expect(flagCodes(files)).not.toContain('example-missing-word')
  })

  it('flags entries in the uncertain list', () => {
    const files = [batch('001', { '3000-apple-n': good('apple') }, ['3000-apple-n'])]
    expect(run(files).flags).toContainEqual({
      code: 'uncertain',
      batch: '001',
      wordId: '3000-apple-n',
    })
  })

  it('fails on an uncertain id that is not in the vocabulary', () => {
    expect(codes([batch('001', {}, ['3000-nope-n'])])).toContain('unknown-word-id')
  })

  it('flags a missing example', () => {
    const files = [batch('001', { '3000-apple-n': { thai: 'แอปเปิล', verified: false } })]
    expect(flagCodes(files)).toContain('missing-example')
  })

  it('flags a batch that has not translated all of its words', () => {
    const out = run([batch('001', { '3000-apple-n': good('apple') })])
    const flag = out.flags.find((f) => f.code === 'incomplete-batch')
    expect(flag).toMatchObject({ batch: '001' })
    expect(flag?.detail).toContain('3000-bank-n')
  })
})

describe('buildTranslations: determinism', () => {
  const a = batch('001', { '3000-bank-n': good('bank'), '3000-apple-n': good('apple') })
  const b = batch('002', { '3000-dog-n': good('dog'), '3000-cat-n': good('cat') })

  it('sorts keys, so the output does not depend on entry or file order', () => {
    const forward = serializeTranslations(run([a, b]).translations)
    const backward = serializeTranslations(run([b, a]).translations)
    expect(backward).toBe(forward)
    expect(Object.keys(JSON.parse(forward) as object)).toEqual([
      '3000-apple-n',
      '3000-bank-n',
      '3000-cat-n',
      '3000-dog-n',
    ])
  })

  it('gives identical output on repeated runs', () => {
    expect(serializeTranslations(run([a, b]).translations)).toBe(
      serializeTranslations(run([a, b]).translations),
    )
  })

  it('writes a fixed field order, 2-space JSON and a trailing newline', () => {
    const text = serializeTranslations(run([a, b]).translations)
    expect(text.endsWith('}\n')).toBe(true)
    expect(text).toContain('\n  "3000-apple-n": {\n    "thai"')
    expect(Object.keys(run([a]).translations['3000-apple-n'] ?? {})).toEqual([
      'thai',
      'exampleEn',
      'exampleTh',
      'verified',
    ])
  })

  it('does not mutate its inputs', () => {
    const snapshot = JSON.stringify([a, b])
    run([a, b])
    expect(JSON.stringify([a, b])).toBe(snapshot)
  })
})

describe('buildTranslations: style flags', () => {
  it('flags style problems without failing the build', () => {
    const files = [
      batch('001', {
        '3000-apple-n': good('apple', { thai: 'ก (ข), ค (ง), จ' }),
        '3000-bank-n': good('bank', { thai: 'บ้าง, เลย' }),
      }),
      batch('002', { '3000-cat-n': good('cat'), '3000-dog-n': good('dog') }),
    ]
    const out = run(files)
    expect(out.errors).toEqual([])
    expect(out.flags.map((f) => [f.code, f.wordId])).toEqual([
      ['multiple-notes', '3000-apple-n'],
      ['note-not-at-end', '3000-apple-n'],
      ['particle-as-meaning', '3000-bank-n'],
    ])
  })
})
