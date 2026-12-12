/** Reading the done batches from disk, and the `translations:build` step itself. */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { validateVocab, type LoadedVocab } from '../../src/lib/vocab/validateVocab.ts'
import { buildTranslationsReport } from './buildReport.ts'
import { buildTranslations, serializeTranslations } from './buildTranslations.ts'
import type { RawBatchFile } from './types.ts'

export const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))

export const doneDirOf = (root: string) => path.join(root, 'data', 'translations', 'done')

export function readVocab(root: string): LoadedVocab {
  const json = readJson(path.join(root, 'src', 'data', 'vocab.json'))
  return validateVocab(json, Array.isArray(json) ? json.length : 0)
}

export function readDoneBatches(root: string): RawBatchFile[] {
  const doneDir = doneDirOf(root)
  mkdirSync(doneDir, { recursive: true })
  return readdirSync(doneDir)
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
}

/**
 * Validate every done batch under `root` and merge them into
 * src/data/translations.th.json, plus data/reports/translations-report.md.
 * Returns false (and writes no translations file) if any batch has errors.
 */
export function runBuild(root: string): boolean {
  const output = buildTranslations(readDoneBatches(root), readVocab(root).entries)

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
    return false
  }
  writeFileSync(
    path.join(root, 'src', 'data', 'translations.th.json'),
    serializeTranslations(output.translations),
    'utf8',
  )
  console.log(
    `translations: src/data/translations.th.json (${String(Object.keys(output.translations).length)} entries, ` +
      `${String(output.doneBatches.length)}/${String(output.expectedBatches.length)} batches, ${String(output.flags.length)} flags)`,
  )
  return true
}
