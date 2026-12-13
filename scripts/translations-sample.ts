/**
 * npm run translations:sample -- [--seed N] [--per-group 20] [--force]
 *
 * Writes data/review/review-sample.md, a sheet of translations for a person to
 * check. It changes no translations. A sheet with answers in it is only
 * replaced with --force.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import type { TranslationMap } from '../src/types/translation.ts'
import { readJson, readVocab } from './translations/runBuild.ts'
import {
  DEFAULT_PER_GROUP,
  DEFAULT_SEED,
  drawSample,
  formatSample,
  hasAnswers,
} from './translations/sample.ts'

const root = path.resolve(import.meta.dirname, '..')

function wholeNumber(name: string, text: string | undefined, otherwise: number): number {
  if (text === undefined) return otherwise
  const value = Number(text)
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < 1) {
    throw new Error(`--${name} must be a whole number of 1 or more, not "${text}"`)
  }
  return value
}

function main(): void {
  const { values } = parseArgs({
    options: {
      seed: { type: 'string' },
      'per-group': { type: 'string' },
      force: { type: 'boolean' },
    },
  })
  const seed = wholeNumber('seed', values.seed, DEFAULT_SEED)
  const perGroup = wholeNumber('per-group', values['per-group'], DEFAULT_PER_GROUP)

  const folder = path.join(root, 'data', 'review')
  const file = path.join(folder, 'review-sample.md')
  if (!values.force && existsSync(file) && hasAnswers(readFileSync(file, 'utf8'))) {
    throw new Error(`${file} has answers in it. Keep a copy, then run again with --force.`)
  }

  const groups = drawSample(
    readVocab(root).entries,
    readJson(path.join(root, 'src', 'data', 'translations.th.json')) as TranslationMap,
    { seed, perGroup },
  )
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, formatSample(groups, { seed, perGroup }), 'utf8')
  for (const { title, rows } of groups) console.log(`${String(rows.length).padStart(4)}  ${title}`)
  console.log(`wrote ${file}`)
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
