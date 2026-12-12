// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../src/lib/vocab/testFixtures.ts'
import { applyEdits, formatApplySummary } from './applyEdits.ts'
import { buildTranslations } from './buildTranslations.ts'
import type { RawBatchFile } from './types.ts'

const vocab = ['apple', 'bank', 'cat', 'dog'].map((word) =>
  makeEntry({ word, id: `3000-${word}-n` }),
)
const entry = (word: string) => ({
  thai: 'คำ',
  exampleEn: `I like the ${word}.`,
  exampleTh: 'ชอบ',
  verified: false,
})
const batch = (name: string, words: string[]): RawBatchFile => ({
  fileName: `batch-${name}.json`,
  json: {
    batch: name,
    entries: Object.fromEntries(words.map((w) => [`3000-${w}-n`, entry(w)])),
    uncertain: ['3000-apple-n'],
  },
})
// "dog" is in no done batch: it is still awaiting translation.
const FILES = [batch('001', ['apple', 'bank']), batch('002', ['cat'])]

const run = (edits: unknown) =>
  applyEdits({ exportedAt: '2026-03-01T00:00:00.000Z', edits }, FILES, vocab)

describe('applyEdits', () => {
  it('updates the entry in the batch that has the word, leaving other fields alone', () => {
    const result = run({ '3000-bank-n': { thai: 'ธนาคาร', verified: true } })
    expect(result.errors).toEqual([])
    expect(result.files).toHaveLength(1)
    expect(result.files[0]?.fileName).toBe('batch-001.json')
    expect(result.files[0]?.json.entries['3000-bank-n']).toEqual({
      ...entry('bank'),
      thai: 'ธนาคาร',
      verified: true,
    })
    expect(result.files[0]?.json.entries['3000-apple-n']).toEqual(entry('apple'))
    expect(result.files[0]?.json.uncertain).toEqual(['3000-apple-n'])
    expect(result.changed).toEqual([
      {
        wordId: '3000-bank-n',
        batch: '001',
        fields: [
          { field: 'thai', from: 'คำ', to: 'ธนาคาร' },
          { field: 'verified', from: false, to: true },
        ],
      },
    ])
  })

  it('keeps the field order of the batch files', () => {
    const result = run({ '3000-cat-n': { verified: true, thai: 'แมว' } })
    expect(Object.keys(result.files[0]?.json.entries['3000-cat-n'] ?? {})).toEqual([
      'thai',
      'exampleEn',
      'exampleTh',
      'verified',
    ])
  })

  it('removes an example that was edited to empty', () => {
    const result = run({ '3000-cat-n': { exampleEn: '', exampleTh: '' } })
    expect(result.files[0]?.json.entries['3000-cat-n']).toEqual({ thai: 'คำ', verified: false })
  })

  it('does not change the files it was given', () => {
    const before = JSON.stringify(FILES)
    run({ '3000-cat-n': { thai: 'แมว' } })
    expect(JSON.stringify(FILES)).toBe(before)
  })

  it('skips a word that no done batch has, and says so', () => {
    const result = run({ '3000-dog-n': { thai: 'หมา' }, '3000-cat-n': { thai: 'แมว' } })
    expect(result.errors).toEqual([])
    expect(result.skipped).toEqual(['3000-dog-n'])
    expect(result.changed.map((c) => c.wordId)).toEqual(['3000-cat-n'])
    expect(formatApplySummary(result)).toContain(
      'skipped, not in any done batch yet: 1\n  3000-dog-n',
    )
  })

  it('reports a word that already says what the edit says', () => {
    const result = run({ '3000-cat-n': { thai: 'คำ' } })
    expect(result.unchanged).toEqual(['3000-cat-n'])
    expect(result.files).toEqual([])
  })

  it('fails on an unknown word id, and then writes nothing at all', () => {
    const result = run({ '3000-cat-n': { thai: 'แมว' }, '3000-nope-n': { thai: 'ก' } })
    expect(result.errors).toEqual(['3000-nope-n: not in vocab.json'])
    expect(result.files).toEqual([])
    expect(result.changed).toEqual([])
  })

  it.each([
    [{ thai: '' }, '"thai" must not be empty'],
    [{ thai: 'cat' }, '"thai" has no Thai characters'],
    [{ exampleTh: 'cat' }, '"exampleTh" has no Thai characters'],
    [{ exampleEn: 'a '.repeat(16) }, '"exampleEn" has more than 15 words'],
    [{ exampleEn: 3 }, '"exampleEn" must be a string'],
    [{ verified: 'yes' }, '"verified" must be true or false'],
    [{ note: 'x' }, 'unknown field "note"'],
  ])('rejects %j before writing', (edit, message) => {
    const result = run({ '3000-cat-n': edit })
    expect(result.errors).toEqual([`3000-cat-n: ${message}`])
    expect(result.files).toEqual([])
  })

  it('rejects a file that is not an edits export', () => {
    expect(applyEdits([], FILES, vocab).errors).toHaveLength(1)
    expect(applyEdits({ edits: [] }, FILES, vocab).errors).toHaveLength(1)
  })

  it('produces batches that the translations build accepts, verified included', () => {
    const result = run({ '3000-bank-n': { verified: true, exampleEn: '' } })
    const files = FILES.map((file) => {
      const updated = result.files.find((f) => f.fileName === file.fileName)
      return updated ? { fileName: updated.fileName, json: updated.json } : file
    })
    const built = buildTranslations(files, vocab, 2)
    expect(built.errors).toEqual([])
    expect(built.translations['3000-bank-n']?.verified).toBe(true)
  })
})
