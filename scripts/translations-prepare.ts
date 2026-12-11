/**
 * Write data/translations/todo/batch-NNN.json from src/data/vocab.json.
 * Skips any batch that already has output in data/translations/done/.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { validateVocab } from '../src/lib/vocab/validateVocab.ts'
import { prepareBatches } from './translations/prepareBatches.ts'

const root = path.resolve(import.meta.dirname, '..')
const todoDir = path.join(root, 'data', 'translations', 'todo')
const doneDir = path.join(root, 'data', 'translations', 'done')

const json: unknown = JSON.parse(readFileSync(path.join(root, 'src', 'data', 'vocab.json'), 'utf8'))
const vocab = validateVocab(json, Array.isArray(json) ? json.length : 0)

mkdirSync(todoDir, { recursive: true })
const batches = prepareBatches(vocab.entries)
let written = 0
let skipped = 0
for (const batch of batches) {
  const file = `batch-${batch.batch}.json`
  if (existsSync(path.join(doneDir, file))) {
    skipped += 1
    continue
  }
  writeFileSync(path.join(todoDir, file), `${JSON.stringify(batch, null, 2)}\n`, 'utf8')
  written += 1
}
console.log(
  `${String(batches.length)} batches of up to 100 words: wrote ${String(written)} to data/translations/todo/, ` +
    `skipped ${String(skipped)} that already have output in data/translations/done/`,
)
