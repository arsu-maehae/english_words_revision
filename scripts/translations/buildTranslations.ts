import { LEVELS, LISTS, type VocabEntry } from '../../src/types/vocab.ts'
import type { TranslationEntry } from '../../src/types/translation.ts'
import { prepareBatches } from './prepareBatches.ts'
import {
  countWords,
  hasThaiCharacters,
  MAX_EXAMPLE_WORDS,
} from '../../src/lib/translations/textRules.ts'
import { exampleMentionsWord, styleIssues } from './checks.ts'
import type {
  BuildError,
  BuildFlag,
  BuildOutput,
  CoverageRow,
  DoneBatch,
  RawBatchFile,
} from './types.ts'

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** "batch-007.json" -> "007", or undefined if the name does not fit. */
function batchNameFromFile(fileName: string): string | undefined {
  return /^batch-(\d{3})\.json$/.exec(fileName)?.[1]
}

/**
 * Validate every done batch, merge the good entries, and collect errors (which
 * fail the build) and flags (advice for a human). Nothing is thrown for bad
 * content: the caller decides what to do with `errors`.
 */
export function buildTranslations(
  files: readonly RawBatchFile[],
  vocab: readonly VocabEntry[],
  batchSize?: number,
): BuildOutput {
  const errors: BuildError[] = []
  const flags: BuildFlag[] = []
  const byId = new Map(vocab.map((entry) => [entry.id, entry]))
  const translations: Record<string, TranslationEntry> = {}
  const firstSeenIn = new Map<string, string>()

  const expected = prepareBatches(vocab, batchSize)
  const expectedBatches = expected.map((b) => b.batch)
  const idsInBatch = new Map(expected.map((b) => [b.batch, b.entries.map((e) => e.id)]))
  const doneBatches: string[] = []

  for (const file of [...files].sort((a, b) => compareText(a.fileName, b.fileName))) {
    const fileBatch = batchNameFromFile(file.fileName)
    const batch = fileBatch ?? file.fileName
    const fail = (code: BuildError['code'], message: string, wordId?: string) =>
      errors.push({ code, batch, message, ...(wordId === undefined ? {} : { wordId }) })

    if (fileBatch === undefined) {
      fail('invalid-batch', `${file.fileName}: file name must look like batch-NNN.json`)
      continue
    }
    const json = file.json
    if (!isRecord(json) || !isRecord(json.entries) || !Array.isArray(json.uncertain)) {
      fail(
        'invalid-batch',
        `${file.fileName}: expected { batch, entries: {...}, uncertain: [...] }`,
      )
      continue
    }
    if (json.batch !== fileBatch) {
      fail(
        'batch-name-mismatch',
        `${file.fileName}: "batch" is ${JSON.stringify(json.batch)} but the file name says "${fileBatch}"`,
      )
    }
    doneBatches.push(fileBatch)

    const present = new Set<string>()
    for (const wordId of Object.keys(json.entries).sort(compareText)) {
      const raw = json.entries[wordId]
      const word = byId.get(wordId)
      if (word === undefined) {
        fail('unknown-word-id', `${wordId}: not in vocab.json`, wordId)
        continue
      }
      const firstBatch = firstSeenIn.get(wordId)
      if (firstBatch !== undefined) {
        fail('duplicate-word-id', `${wordId}: also in batch ${firstBatch}`, wordId)
        continue
      }
      firstSeenIn.set(wordId, fileBatch)
      present.add(wordId)

      if (!isRecord(raw)) {
        fail('invalid-entry', `${wordId}: entry is not an object`, wordId)
        continue
      }
      const entryErrors = errors.length
      const { thai, exampleEn, exampleTh, verified } = raw

      if (typeof thai !== 'string' || thai.trim() === '') {
        fail('empty-thai', `${wordId}: "thai" is missing or empty`, wordId)
      } else if (!hasThaiCharacters(thai)) {
        fail('thai-no-thai-characters', `${wordId}: "thai" has no Thai characters: ${thai}`, wordId)
      }
      for (const [field, value] of [
        ['exampleEn', exampleEn],
        ['exampleTh', exampleTh],
      ] as const) {
        if (value !== undefined && typeof value !== 'string') {
          fail('invalid-entry', `${wordId}: "${field}" is not a string`, wordId)
        }
      }
      if (typeof exampleTh === 'string' && !hasThaiCharacters(exampleTh)) {
        fail(
          'example-th-no-thai-characters',
          `${wordId}: "exampleTh" has no Thai characters`,
          wordId,
        )
      }
      // true is legitimate only via translations:apply-edits (see GUIDELINES.md); the
      // build cannot tell who wrote it.
      if (typeof verified !== 'boolean') {
        fail(
          'verified-not-boolean',
          `${wordId}: "verified" must be true or false, got ${JSON.stringify(verified)}`,
          wordId,
        )
      }
      if (typeof exampleEn === 'string' && countWords(exampleEn) > MAX_EXAMPLE_WORDS) {
        fail(
          'example-en-too-long',
          `${wordId}: "exampleEn" has ${String(countWords(exampleEn))} words (max ${String(MAX_EXAMPLE_WORDS)})`,
          wordId,
        )
      }
      if (errors.length > entryErrors) continue

      // Flags
      if (typeof exampleEn !== 'string' || typeof exampleTh !== 'string') {
        flags.push({ code: 'missing-example', batch: fileBatch, wordId })
      } else if (!exampleMentionsWord(word.word, exampleEn)) {
        flags.push({ code: 'example-missing-word', batch: fileBatch, wordId, detail: exampleEn })
      }

      for (const code of styleIssues(
        thai as string,
        typeof exampleEn === 'string' ? exampleEn : undefined,
      )) {
        flags.push({ code, batch: fileBatch, wordId })
      }

      // Fixed key order keeps the output byte-stable.
      translations[wordId] = {
        thai: thai as string,
        ...(typeof exampleEn === 'string' ? { exampleEn } : {}),
        ...(typeof exampleTh === 'string' ? { exampleTh } : {}),
        verified: verified as boolean,
      }
    }

    for (const wordId of json.uncertain) {
      if (typeof wordId !== 'string' || !byId.has(wordId)) {
        fail('unknown-word-id', `uncertain list: ${JSON.stringify(wordId)} is not in vocab.json`)
      } else {
        flags.push({ code: 'uncertain', batch: fileBatch, wordId })
      }
    }

    const missing = (idsInBatch.get(fileBatch) ?? []).filter((id) => !present.has(id))
    if (missing.length > 0) {
      flags.push({
        code: 'incomplete-batch',
        batch: fileBatch,
        wordId: missing[0] ?? '',
        detail: `${String(missing.length)} of the batch's words have no translation: ${missing.join(', ')}`,
      })
    }
  }

  // Sorted keys make the merged file deterministic.
  const sorted = Object.fromEntries(
    Object.entries(translations).sort(([a], [b]) => compareText(a, b)),
  )

  const coverage: CoverageRow[] = LISTS.flatMap((list) =>
    LEVELS.map((level) => {
      const inGroup = vocab.filter((entry) => entry.list === list && entry.level === level)
      return {
        list,
        level,
        translated: inGroup.filter((entry) => Object.hasOwn(sorted, entry.id)).length,
        total: inGroup.length,
      }
    }).filter((row) => row.total > 0),
  )

  return {
    translations: sorted,
    errors,
    flags,
    coverage,
    expectedBatches,
    doneBatches: [...new Set(doneBatches)].sort(compareText),
    missingBatches: expectedBatches.filter((name) => !doneBatches.includes(name)),
    vocab,
  }
}

/** Serialize the merged map: 2-space JSON, trailing newline. */
export const serializeTranslations = (map: Record<string, TranslationEntry>): string =>
  `${JSON.stringify(map, null, 2)}\n`

export type { DoneBatch }
