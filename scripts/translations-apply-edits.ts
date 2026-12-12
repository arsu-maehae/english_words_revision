/**
 * npm run translations:apply-edits -- <edits.json> [--root <dir>]
 *
 * Writes the edits exported from the app into the done batches that hold those
 * words, prints what changed, then runs translations:build. Nothing is written
 * if the file has any error. `--root` points at another copy of the data
 * (a folder with data/ and src/data/), for trying it out.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { applyEdits, formatApplySummary } from './translations/applyEdits.ts'
import {
  doneDirOf,
  readDoneBatches,
  readJson,
  readVocab,
  runBuild,
} from './translations/runBuild.ts'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { root: { type: 'string' } },
})

/** Relative paths are relative to where npm was run from. */
const from = process.env.INIT_CWD ?? process.cwd()
const root = values.root ? path.resolve(from, values.root) : path.resolve(import.meta.dirname, '..')

function main(): void {
  const [file, ...extra] = positionals
  if (file === undefined || extra.length > 0) {
    throw new Error('usage: npm run translations:apply-edits -- <edits.json> [--root <dir>]')
  }
  const result = applyEdits(
    readJson(path.resolve(from, file)),
    readDoneBatches(root),
    readVocab(root).entries,
  )
  if (result.errors.length > 0) {
    for (const error of result.errors) console.error(`error: ${error}`)
    throw new Error(`${String(result.errors.length)} error(s); nothing was changed.`)
  }

  for (const { fileName, json } of result.files) {
    const target = path.join(doneDirOf(root), fileName)
    // Keep the line endings the file already has (git may check it out with CRLF).
    const eol = readFileSync(target, 'utf8').includes('\r\n') ? '\r\n' : '\n'
    writeFileSync(target, `${JSON.stringify(json, null, 2)}\n`.replaceAll('\n', eol), 'utf8')
  }
  console.log(formatApplySummary(result))
  console.log('\nrunning translations:build ...')
  if (!runBuild(root)) process.exitCode = 1
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
