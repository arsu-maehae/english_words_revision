import { LEVELS, type ListId, type VocabEntry } from '../../src/types/vocab.ts'
import { applyOverrides } from './applyOverrides.ts'
import { DataError } from './errors.ts'
import { flagDuplicateNoNote, flagPossibleDuplicates, flagUnusualLevel } from './flags.ts'
import { assignIds } from './makeId.ts'
import { mergeLists } from './mergeLists.ts'
import { normalizePos } from './normalizePos.ts'
import { cleanWord } from './cleanWord.ts'
import { parseCsv } from './parse.ts'
import type {
  AppliedOverride,
  DroppedEntry,
  IdentifiedEntry,
  InvalidRow,
  Override,
  OverrideDrop,
  ParsedRow,
  WorkingEntry,
} from './types.ts'

export interface SourceFile {
  /** File name, used in messages and the report. */
  name: string
  list: ListId
  text: string
  /** When set, the build fails if the file has a different number of data rows. */
  expectedRows?: number
}

export interface FileStat {
  name: string
  list: ListId
  rowsRead: number
  invalidRows: number
  entriesOutput: number
  /** Dropped because the other list has the same word + pos. */
  entriesDropped: number
  /** Dropped by a "drop" override. */
  droppedByOverride: number
}

export interface BuildResult {
  entries: VocabEntry[]
  files: FileStat[]
  invalid: InvalidRow[]
  dropped: DroppedEntry[]
  droppedByOverride: OverrideDrop[]
  overrides: AppliedOverride[]
}

function toWorkingEntry(row: ParsedRow, fileName: string): WorkingEntry {
  try {
    return {
      list: row.list,
      row: row.row,
      rawWord: row.word,
      rawPos: row.pos,
      word: cleanWord(row.word),
      posRaw: row.pos,
      pos: normalizePos(row.pos),
      level: row.level,
      note: row.note,
      flags: [],
    }
  } catch (error) {
    if (error instanceof DataError) {
      throw new DataError(
        `${fileName} data row ${String(row.row)} (word "${row.word}", pos "${row.pos}"): ${error.message}`,
      )
    }
    throw error
  }
}

/** Code-unit comparison, so the order never depends on the machine's locale. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function wordSortKey(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function compareEntries(a: IdentifiedEntry, b: IdentifiedEntry): number {
  return (
    compareText(a.list, b.list) ||
    LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) ||
    compareText(wordSortKey(a.word), wordSortKey(b.word)) ||
    compareText(a.word, b.word)
  )
}

function toVocabEntry(entry: IdentifiedEntry): VocabEntry {
  return {
    id: entry.id,
    word: entry.word,
    pos: entry.pos,
    posRaw: entry.posRaw,
    level: entry.level,
    list: entry.list,
    ...(entry.note === undefined ? {} : { note: entry.note }),
    flags: [...entry.flags].sort(compareText),
  }
}

/** The whole pipeline: parse -> clean -> override -> flag -> merge -> ids -> sort. */
export function buildVocab(
  files: readonly SourceFile[],
  overrides: readonly Override[],
): BuildResult {
  const invalid: InvalidRow[] = []
  const working: WorkingEntry[] = []
  const rowsRead = new Map<string, number>()

  for (const file of files) {
    const parsed = parseCsv(file.text, file.list)
    if (file.expectedRows !== undefined && parsed.rowsRead !== file.expectedRows) {
      throw new DataError(
        `${file.name}: expected ${String(file.expectedRows)} data rows but found ${String(parsed.rowsRead)}`,
      )
    }
    rowsRead.set(file.name, parsed.rowsRead)
    invalid.push(...parsed.invalid)
    for (const row of parsed.rows) working.push(toWorkingEntry(row, file.name))
  }

  const overridden = applyOverrides(working, overrides)
  const flagged = flagPossibleDuplicates(flagDuplicateNoNote(flagUnusualLevel(overridden.entries)))
  const { kept, dropped } = mergeLists(flagged)
  const entries = assignIds(kept).sort(compareEntries).map(toVocabEntry)

  const stats = files.map((file): FileStat => ({
    name: file.name,
    list: file.list,
    rowsRead: rowsRead.get(file.name) ?? 0,
    invalidRows: invalid.filter((row) => row.list === file.list).length,
    entriesOutput: entries.filter((entry) => entry.list === file.list).length,
    entriesDropped: dropped.filter((item) => item.entry.list === file.list).length,
    droppedByOverride: overridden.dropped.filter((item) => item.entry.list === file.list).length,
  }))

  return {
    entries,
    files: stats,
    invalid,
    dropped,
    droppedByOverride: overridden.dropped,
    overrides: overridden.applied,
  }
}

/** Stable, pretty-printed JSON with a trailing newline. */
export function serializeVocab(entries: readonly VocabEntry[]): string {
  return `${JSON.stringify(entries, null, 2)}\n`
}
