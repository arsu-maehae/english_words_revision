/**
 * Validate every data/translations/done/batch-NNN.json and merge them into
 * src/data/translations.th.json, plus data/reports/translations-report.md.
 * Exits non-zero (and writes no translations file) if any batch has errors.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { validateVocab } from '../src/lib/vocab/validateVocab.ts'
import { buildTranslationsReport } from './translations/buildReport.ts'
import { buildTranslations, serializeTranslations } from './translations/buildTranslations.ts'
import type { RawBatchFile } from './translations/types.ts'

const root = path.resolve(import.meta.dirname, '..')
const doneDir = path.join(root, 'data', 'translations', 'done')
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))

const vocabJson = readJson(path.join(root, 'src', 'data', 'vocab.json'))
const vocab = validateVocab(vocabJson, Array.isArray(vocabJson) ? vocabJson.length : 0)

mkdirSync(doneDir, { recursive: true })
const files: RawBatchFile[] = readdirSync(doneDir)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((fileName) => {
    try {
      return { fileName, json: readJson(path.join(doneDir, fileName)) }
    } catch (error) {
      throw new Error(
        `${fileName} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      )
    }
  })

const output = buildTranslations(files, vocab.entries)

mkdirSync(path.join(root, 'data', 'reports'), { recursive: true })
writeFileSync(
  path.join(root, 'data', 'reports', 'translations-report.md'),
  buildTranslationsReport(output),
  'utf8',
)
console.log('report: data/reports/translations-report.md')

if (output.errors.length > 0) {
  for (const error of output.errors)
    console.error(`error [${error.code}] batch ${error.batch}: ${error.message}`)
  console.error(`${String(output.errors.length)} error(s); translations.th.json not written.`)
  process.exitCode = 1
} else {
  writeFileSync(
    path.join(root, 'src', 'data', 'translations.th.json'),
    serializeTranslations(output.translations),
    'utf8',
  )
  console.log(
    `translations: src/data/translations.th.json (${String(Object.keys(output.translations).length)} entries, ` +
      `${String(output.doneBatches.length)}/${String(output.expectedBatches.length)} batches, ${String(output.flags.length)} flags)`,
  )
}
