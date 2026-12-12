/**
 * Apply an edits.json exported from the app to the done translation batches.
 * Pure: the caller reads and writes the files.
 */
import {
  countWords,
  hasThaiCharacters,
  MAX_EXAMPLE_WORDS,
} from '../../src/lib/translations/textRules.ts'
import type { TranslationEntry } from '../../src/types/translation.ts'
import type { VocabEntry } from '../../src/types/vocab.ts'
import type { DoneBatch, RawBatchFile } from './types.ts'

const FIELDS = ['thai', 'exampleEn', 'exampleTh', 'verified'] as const
type Field = (typeof FIELDS)[number]

type Edit = Partial<TranslationEntry>

export interface FieldChange {
  field: Field
  /** undefined: the field was not there before. */
  from: string | boolean | undefined
  /** undefined: the field is removed. */
  to: string | boolean | undefined
}

export interface WordChange {
  wordId: string
  batch: string
  fields: FieldChange[]
}

export interface ApplyResult {
  /** If any, nothing may be written. */
  errors: string[]
  /** Only the batch files that changed. */
  files: { fileName: string; json: DoneBatch }[]
  changed: WordChange[]
  /** Words whose batch already says what the edit says. */
  unchanged: string[]
  /** Words no done batch holds yet: nothing to apply the edit to. */
  skipped: string[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Why this value is not acceptable for this field, or undefined if it is. */
function problemWith(field: string, value: unknown): string | undefined {
  if (field === 'verified') {
    return typeof value === 'boolean' ? undefined : '"verified" must be true or false'
  }
  if (field !== 'thai' && field !== 'exampleEn' && field !== 'exampleTh') {
    return `unknown field "${field}"`
  }
  if (typeof value !== 'string') return `"${field}" must be a string`
  if (field === 'thai' && value.trim() === '') return '"thai" must not be empty'
  if (field !== 'exampleEn' && value !== '' && !hasThaiCharacters(value)) {
    return `"${field}" has no Thai characters`
  }
  if (field === 'exampleEn' && countWords(value) > MAX_EXAMPLE_WORDS) {
    return `"exampleEn" has more than ${String(MAX_EXAMPLE_WORDS)} words`
  }
  return undefined
}

/** The edits of the file, keyed by word id, and what is wrong with them. */
function readEdits(json: unknown, vocabIds: ReadonlySet<string>) {
  const edits = new Map<string, Edit>()
  const errors: string[] = []
  if (!isRecord(json) || !isRecord(json.edits)) {
    return { edits, errors: ['expected { "exportedAt": ..., "edits": { wordId: {...} } }'] }
  }
  for (const [wordId, edit] of Object.entries(json.edits)) {
    if (!vocabIds.has(wordId)) errors.push(`${wordId}: not in vocab.json`)
    else if (!isRecord(edit)) errors.push(`${wordId}: the edit is not an object`)
    else {
      const problems = Object.entries(edit)
        .map(([field, value]) => problemWith(field, value))
        .filter((problem) => problem !== undefined)
      errors.push(...problems.map((problem) => `${wordId}: ${problem}`))
      edits.set(wordId, edit)
    }
  }
  return { edits, errors }
}

/** The entry with the edit on top. An example edited to '' is removed. */
function apply(entry: TranslationEntry, edit: Edit): TranslationEntry {
  const merged = { ...entry, ...edit }
  const { thai, exampleEn, exampleTh, verified } = merged
  // The order the batch files are written in.
  return {
    thai,
    ...(exampleEn === undefined || exampleEn === '' ? {} : { exampleEn }),
    ...(exampleTh === undefined || exampleTh === '' ? {} : { exampleTh }),
    verified,
  }
}

export function applyEdits(
  editsJson: unknown,
  files: readonly RawBatchFile[],
  vocab: readonly VocabEntry[],
): ApplyResult {
  const { edits, errors } = readEdits(editsJson, new Set(vocab.map((entry) => entry.id)))
  const result: ApplyResult = { errors, files: [], changed: [], unchanged: [], skipped: [] }
  if (errors.length > 0) return result

  const found = new Set<string>()
  for (const file of [...files].sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) {
    const json = file.json
    if (!isRecord(json) || !isRecord(json.entries)) {
      result.errors.push(`${file.fileName}: not a batch file`)
      continue
    }
    const batch = json as unknown as DoneBatch
    const entries = { ...batch.entries }
    let touched = false
    for (const [wordId, edit] of edits) {
      const before = entries[wordId]
      if (before === undefined) continue
      found.add(wordId)
      const after = apply(before, edit)
      const fields = FIELDS.filter((field) => before[field] !== after[field]).map((field) => ({
        field,
        from: before[field],
        to: after[field],
      }))
      if (fields.length === 0) {
        result.unchanged.push(wordId)
        continue
      }
      entries[wordId] = after
      touched = true
      result.changed.push({
        wordId,
        batch: batch.batch,
        fields,
      })
    }
    if (touched) result.files.push({ fileName: file.fileName, json: { ...batch, entries } })
  }
  result.skipped = [...edits.keys()].filter((wordId) => !found.has(wordId)).sort()
  if (result.errors.length > 0) result.files = []
  return result
}

const shown = (value: string | boolean | undefined) =>
  value === undefined ? '(none)' : JSON.stringify(value)

/** What the script prints after applying. Every skipped id is listed. */
export function formatApplySummary(result: ApplyResult): string {
  const lines = [
    `updated: ${String(result.changed.length)} word(s) in ${String(result.files.length)} batch file(s)`,
    ...result.changed.flatMap((change) => [
      `  ${change.wordId} (batch ${change.batch})`,
      ...change.fields.map(({ field, from, to }) => `    ${field}: ${shown(from)} -> ${shown(to)}`),
    ]),
    `already up to date: ${String(result.unchanged.length)}`,
    ...result.unchanged.map((wordId) => `  ${wordId}`),
    `skipped, not in any done batch yet: ${String(result.skipped.length)}`,
    ...result.skipped.map((wordId) => `  ${wordId}`),
  ]
  return lines.join('\n')
}
