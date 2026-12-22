import type { Level, ListId, PartOfSpeech, VocabEntry } from '../../src/types/vocab.ts'
import type { TranslationEntry } from '../../src/types/translation.ts'
import type { StyleIssueCode } from './checks.ts'

/** What a translator needs to see for one word. */
export interface TodoEntry {
  id: string
  word: string
  pos: PartOfSpeech[]
  posRaw: string
  level?: Level
  list: ListId
  note?: string
}

/** data/translations/todo/batch-NNN.json */
export interface TodoBatch {
  batch: string
  entries: TodoEntry[]
}

/** data/translations/done/batch-NNN.json */
export interface DoneBatch {
  batch: string
  entries: Record<string, TranslationEntry>
  uncertain: string[]
}

export type ErrorCode =
  | 'invalid-batch'
  | 'batch-name-mismatch'
  | 'invalid-entry'
  | 'unknown-word-id'
  | 'duplicate-word-id'
  | 'empty-thai'
  | 'thai-no-thai-characters'
  | 'example-th-no-thai-characters'
  | 'verified-not-boolean'
  | 'example-en-too-long'

export type FlagCode =
  'example-missing-word' | 'uncertain' | 'missing-example' | 'incomplete-batch' | StyleIssueCode

/** Something that makes the build fail. */
export interface BuildError {
  code: ErrorCode
  batch: string
  wordId?: string
  message: string
}

/** Something worth a human look that does not fail the build. */
export interface BuildFlag {
  code: FlagCode
  batch: string
  wordId: string
  detail?: string
}

export interface CoverageRow {
  list: ListId
  level: Level
  translated: number
  total: number
}

/** A done batch file as read from disk: not yet validated. */
export interface RawBatchFile {
  fileName: string
  json: unknown
}

export interface BuildOutput {
  translations: Record<string, TranslationEntry>
  errors: BuildError[]
  flags: BuildFlag[]
  coverage: CoverageRow[]
  expectedBatches: string[]
  doneBatches: string[]
  missingBatches: string[]
  vocab: readonly VocabEntry[]
}
