// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../src/lib/vocab/testFixtures.ts'
import { buildTranslationsReport, formatBatchRanges } from './buildReport.ts'
import { buildTranslations } from './buildTranslations.ts'

describe('formatBatchRanges', () => {
  it('collapses consecutive batches into ranges', () => {
    expect(formatBatchRanges(['002', '003', '004', '007', '009', '010'])).toBe(
      '002–004, 007, 009–010',
    )
    expect(formatBatchRanges(['005'])).toBe('005')
    expect(formatBatchRanges([])).toBe('')
  })
})

describe('buildTranslationsReport', () => {
  const vocab = ['apple', 'bank', 'cat', 'dog', 'egg'].map((word) =>
    makeEntry({ word, id: `3000-${word}-n` }),
  )
  const entry = (extra = {}) => ({
    thai: 'คำ',
    exampleEn: 'I like the apple.',
    exampleTh: 'ชอบ',
    verified: false,
    ...extra,
  })
  const files = [
    {
      fileName: 'batch-001.json',
      json: {
        batch: '001',
        entries: { '3000-apple-n': entry(), '3000-bank-n': entry({ exampleEn: 'Nothing here.' }) },
        uncertain: ['3000-apple-n'],
      },
    },
  ]
  const report = buildTranslationsReport(buildTranslations(files, vocab, 2))

  it('summarises coverage and batches', () => {
    expect(report).toContain('Words translated: **2** of 5 (40.0%)')
    expect(report).toContain('Batches done: **1** of 3')
    expect(report).toContain('| 3000 | A1 | 2 | 5 | 40.0 |')
    expect(report).toMatch(/## Missing batches\n\n002–003\n/)
  })

  it('lists the flags with their words', () => {
    expect(report).toContain('### Uncertain (translator was unsure of the sense) (1)')
    expect(report).toContain('| 001 | 3000-apple-n | apple |')
    expect(report).toContain('### English example does not seem to contain the word (1)')
    expect(report).toContain('| 001 | 3000-bank-n | bank |')
  })

  it('shows errors when there are some, and none otherwise', () => {
    expect(report).not.toContain('## Errors')
    const bad = buildTranslationsReport(
      buildTranslations(
        [
          {
            fileName: 'batch-001.json',
            json: { batch: '001', entries: { x: entry() }, uncertain: [] },
          },
        ],
        vocab,
        2,
      ),
    )
    expect(bad).toContain('## Errors')
    expect(bad).toContain('unknown-word-id')
  })

  it('is deterministic', () => {
    expect(buildTranslationsReport(buildTranslations(files, vocab, 2))).toBe(report)
  })
})
