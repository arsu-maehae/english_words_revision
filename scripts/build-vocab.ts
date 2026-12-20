/**
 * Build src/data/vocab.json and data/reports/vocab-report.md from the raw
 * Oxford CSVs. All logic lives in scripts/vocab/; this file only does I/O.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseOverrides } from './vocab/applyOverrides.ts'
import { buildReport } from './vocab/buildReport.ts'
import { DataError } from './vocab/errors.ts'
import { buildLocalPacks } from './vocab/localPacks.ts'
import { buildVocab, serializeVocab, type SourceFile } from './vocab/pipeline.ts'

const root = path.resolve(import.meta.dirname, '..')
const read = (...parts: string[]) => readFileSync(path.join(root, ...parts), 'utf8')
const write = (text: string, ...parts: string[]) => {
  const target = path.join(root, ...parts)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, text, 'utf8')
}

const files: SourceFile[] = [
  {
    name: 'oxford_3000.csv',
    list: '3000',
    text: read('data', 'raw', 'oxford_3000.csv'),
    expectedRows: 3778,
  },
  {
    name: 'oxford_5000.csv',
    list: '5000',
    text: read('data', 'raw', 'oxford_5000.csv'),
    expectedRows: 2156,
  },
]

try {
  const overrides = parseOverrides(JSON.parse(read('data', 'overrides.json')) as unknown)
  const result = buildVocab(files, overrides)

  write(buildReport(result), 'data', 'reports', 'vocab-report.md')
  console.log(`report: data/reports/vocab-report.md`)

  if (result.invalid.length > 0) {
    console.error(
      `error: ${String(result.invalid.length)} invalid row(s); see the report. vocab.json not written.`,
    )
    process.exitCode = 1
  } else {
    write(serializeVocab(result.entries), 'src', 'data', 'vocab.json')
    console.log(
      `vocab:  src/data/vocab.json (${String(result.entries.length)} entries, ` +
        `${String(result.dropped.length)} dropped, ${String(result.overrides.length)} overrides)`,
    )
  }

  // Optional private packs: built apart from vocab.json, never committed.
  const packs = buildLocalPacks(root)
  if (packs.length === 0) console.log('local packs: none (data/local/ is absent or empty)')
  for (const pack of packs) {
    console.log(
      `local pack: src/data/local/${pack.id}/pack.json (${String(pack.entries)} entries, not committed)`,
    )
  }
} catch (error) {
  if (error instanceof DataError) {
    console.error(`error: ${error.message}`)
    process.exitCode = 1
  } else {
    throw error
  }
}
