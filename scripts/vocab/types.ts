import type { Level, ListId, PartOfSpeech } from '../../src/types/vocab.ts'

/** A validated CSV row. */
export interface ParsedRow {
  list: ListId
  /** 1-based data row number (the header is not counted). */
  row: number
  word: string
  pos: string
  level: Level
  note: string | undefined
}

/** A CSV row that failed validation. Reported, never silently dropped. */
export interface InvalidRow {
  list: ListId
  row: number
  reason: string
  fields: Record<string, string>
}

export interface ParseResult {
  rows: ParsedRow[]
  invalid: InvalidRow[]
  /** Valid + invalid data rows. */
  rowsRead: number
}

/** An entry part-way through the pipeline (no id yet). */
export interface WorkingEntry {
  list: ListId
  row: number
  /** Word exactly as in the CSV. Used to match overrides. */
  rawWord: string
  /** Pos exactly as in the CSV. Used to match overrides. */
  rawPos: string
  word: string
  posRaw: string
  pos: PartOfSpeech[]
  level: Level
  note: string | undefined
  flags: string[]
}

export type IdentifiedEntry = WorkingEntry & { id: string }

export interface Override {
  match: { list: ListId; word: string; pos: string }
  set: { word?: string; pos?: string }
  reason: string
}

export interface AppliedOverride {
  override: Override
  /** Rows the override changed, as they were before the change. */
  matched: { row: number; word: string; posRaw: string }[]
}

export interface DroppedEntry {
  entry: WorkingEntry
  reason: 'cross-list-overlap'
  /** The 3000-list entries that were kept instead. */
  keptInstead: WorkingEntry[]
}
