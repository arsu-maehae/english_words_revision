/**
 * The "numbered CSV" formats of a local data pack (see docs/local-packs.md):
 * - `classic`: columns no, word, pos, sense, thai, level, source;
 * - `examples`: columns no, word, pos, meaning_th, example_en, example_th, note,
 *   source. It has no level and no sense, brings an example sentence for every
 *   word, and keeps each word once.
 * - `idioms`: columns no, idiom, pos, meaning_en, meaning_th, example_en,
 *   example_th, note. Like `examples`, but the headword is an expression, the
 *   English meaning is kept as the entry's `sense`, and there is no source column.
 *
 * It has its own small pipeline, apart from the Oxford one, because such a
 * source numbers its rows, carries its own Thai, and writes parts of speech out
 * in full. Its entries are never merged with the Oxford ones: the same headword
 * is a separate entry with a separate card.
 *
 * - The id comes from the `no` column, with the pack's prefix: `<prefix>-0001`.
 *   It does not depend on the word, so a corrected spelling or a reordered file
 *   keeps every id.
 * - `sense` stays its own field, as the source writes it.
 * - Corrections go in the pack's overrides file, each with a reason, matched by
 *   `no` and word. One that matches nothing fails the build.
 */
import Papa from 'papaparse'
import { hasThaiCharacters } from '../../src/lib/translations/textRules.ts'
import type { TranslationEntry } from '../../src/types/translation.ts'
import {
  LEVELS,
  PARTS_OF_SPEECH,
  type Level,
  type PartOfSpeech,
  type VocabEntry,
} from '../../src/types/vocab.ts'
import { splitByMark } from '../../src/lib/review/highlight.ts'
import { cleanWord } from './cleanWord.ts'
import { DataError } from './errors.ts'
import { generateMark } from './exampleMark.ts'
import { formsOf, spokenText, type Forms } from './forms.ts'
import type { InvalidRow } from './types.ts'

export const NUMBERED_CSV_HEADER = [
  'no',
  'word',
  'pos',
  'sense',
  'thai',
  'level',
  'source',
] as const

export const EXAMPLE_CSV_HEADER = [
  'no',
  'word',
  'pos',
  'meaning_th',
  'example_en',
  'example_th',
  'note',
  'source',
] as const

export const IDIOM_CSV_HEADER = [
  'no',
  'idiom',
  'pos',
  'meaning_en',
  'meaning_th',
  'example_en',
  'example_th',
  'note',
] as const

export type CsvLayout = 'classic' | 'examples' | 'idioms'

/** What the format needs to know about the pack it reads. */
export interface NumberedCsvOptions {
  /** For messages. */
  fileName: string
  /** The `list` of every entry. */
  list: string
  /** Ids are `${idPrefix}-${no}`, `no` padded to four digits. */
  idPrefix: string
  /** The columns of the file. Default `classic`. */
  layout?: CsvLayout
}

/** A row of the source file, checked but not yet corrected. */
export interface NumberedRow {
  /** The `no` column. */
  no: number
  /** 1-based data row (the header is not counted). */
  row: number
  word: string
  pos: string
  sense: string
  thai: string
  /** None in the `examples` and `idioms` layouts. */
  level?: Level
  source: string
  /** The `examples` and `idioms` layouts only. */
  exampleEn?: string
  exampleTh?: string
  note?: string
}

export interface NumberedOverride {
  match: { no: number; word: string }
  /** `pos` and `sense` correct the source; the others replace a generated form. */
  set: {
    pos?: string
    sense?: string
    display?: string
    also?: string[]
    speech?: string
    exampleMark?: string
  }
  reason: string
}

/** A cell the build left out, with why. */
export interface IgnoredCell {
  no: number
  word: string
  column: string
  value: string
  why: string
}

export interface AppliedOverride {
  override: NumberedOverride
  /** The row as it was before the change. */
  before: Pick<NumberedRow, 'no' | 'word' | 'pos' | 'sense'>
}

export interface NumberedBuild {
  entries: VocabEntry[]
  /** The source's own Thai, by entry id. Never verified. */
  translations: Record<string, TranslationEntry>
  invalid: InvalidRow[]
  applied: AppliedOverride[]
  rowsRead: number
  sources: string[]
  /** Cells that were not usable and were left out (the file itself is not changed). */
  ignored: IgnoredCell[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isLevel = (value: string): value is Level => (LEVELS as readonly string[]).includes(value)

/** `<prefix>-0007`: the source's number, four digits or more. */
export const numberedId = (idPrefix: string, no: number): string =>
  `${idPrefix}-${String(no).padStart(4, '0')}`

/** Read the file. Invalid rows are collected, never dropped silently. */
/** What a spreadsheet writes into a cell whose formula failed ("#NAME?", "#REF!"). */
const SPREADSHEET_ERROR = /^#(?:NAME\?|REF!|VALUE!|N\/A|DIV\/0!|NULL!|NUM!)$/i

export function parseNumberedCsv(
  text: string,
  fileName: string,
  layout: CsvLayout = 'classic',
): {
  rows: NumberedRow[]
  invalid: InvalidRow[]
  rowsRead: number
  ignored: IgnoredCell[]
} {
  const header =
    layout === 'examples'
      ? EXAMPLE_CSV_HEADER
      : layout === 'idioms'
        ? IDIOM_CSV_HEADER
        : NUMBERED_CSV_HEADER
  const wordColumn = layout === 'idioms' ? 'idiom' : 'word'
  const result = Papa.parse<Record<string, string>>(text.startsWith('﻿') ? text.slice(1) : text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
    transform: (value) => value.trim(),
  })
  const firstError = result.errors[0]
  if (firstError) {
    const where = firstError.row === undefined ? '' : ` (data row ${String(firstError.row + 1)})`
    throw new DataError(`Malformed CSV ${fileName}${where}: ${firstError.message}`)
  }
  const fields = result.meta.fields ?? []
  if (fields.join(',') !== header.join(',')) {
    throw new DataError(
      `Unexpected header in ${fileName}: got "${fields.join(',')}", expected "${header.join(',')}"`,
    )
  }

  const rows: NumberedRow[] = []
  const invalid: InvalidRow[] = []
  const ignored: IgnoredCell[] = []
  const seenNo = new Set<number>()
  const seenWord = new Map<string, number>()
  result.data.forEach((fieldsOfRow, index) => {
    const row = index + 1
    const get = (name: string) => fieldsOfRow[name] ?? ''
    const no = /^\d+$/.test(get('no')) ? Number(get('no')) : 0

    const withExamples = layout !== 'classic'
    const thai = withExamples ? get('meaning_th') : get('thai')
    const level = get('level')
    const word = get(wordColumn)
    let problem: string | undefined
    if (no < 1) problem = `"no" is not a positive whole number: "${get('no')}"`
    else if (seenNo.has(no)) problem = `"no" ${String(no)} appears twice`
    else if (word === '') problem = `empty ${wordColumn}`
    else if (!withExamples && !isLevel(level)) {
      problem = `invalid level "${level}" (expected ${LEVELS.join('/')})`
    } else if (thai === '') problem = withExamples ? 'empty meaning_th' : 'empty thai'
    else if (!hasThaiCharacters(thai)) {
      problem = `${withExamples ? 'meaning_th' : 'thai'} has no Thai characters`
    } else if (withExamples) {
      const key = word.toLowerCase()
      const other = seenWord.get(key)
      if (other !== undefined) problem = `the ${wordColumn} "${word}" is also no ${String(other)}`
      else if (get('pos') === '') problem = 'empty pos'
      else if (layout === 'idioms' && get('meaning_en') === '') problem = 'empty meaning_en'
      else if (get('example_en') === '') problem = 'empty example_en'
      else if (get('example_th') === '') problem = 'empty example_th'
      else if (!hasThaiCharacters(get('example_th'))) {
        problem = 'example_th has no Thai characters'
      }
    }

    if (problem !== undefined) {
      invalid.push({ list: '', row, reason: problem, fields: fieldsOfRow })
      return
    }
    seenNo.add(no)
    seenWord.set(word.toLowerCase(), no)
    const base = { no, row, word, pos: get('pos'), thai, source: get('source') }
    if (!withExamples) {
      if (!isLevel(level)) return
      rows.push({ ...base, sense: get('sense'), level })
      return
    }
    let note = get('note')
    if (SPREADSHEET_ERROR.test(note)) {
      ignored.push({
        no,
        word,
        column: 'note',
        value: note,
        why: 'a spreadsheet error, not a note',
      })
      note = ''
    }
    rows.push({
      ...base,
      sense: get('meaning_en'),
      exampleEn: get('example_en'),
      exampleTh: get('example_th'),
      ...(note === '' ? {} : { note }),
    })
  })
  return { rows, invalid, rowsRead: result.data.length, ignored }
}

const SOURCE_KEYS = ['pos', 'sense']
const SETTABLE = [...SOURCE_KEYS, 'display', 'also', 'speech', 'exampleMark']

/** Check the shape of a pack's overrides file. */
export function parseNumberedOverrides(json: unknown): NumberedOverride[] {
  if (!Array.isArray(json)) throw new DataError('the overrides file must be a list')
  return json.map((item: unknown, index) => {
    const where = `overrides[${String(index)}]`
    if (!isRecord(item) || !isRecord(item.match) || !isRecord(item.set)) {
      throw new DataError(`${where}: needs "match" and "set"`)
    }
    const { match, set, reason } = item
    if (typeof match.no !== 'number' || typeof match.word !== 'string') {
      throw new DataError(`${where}: "match" needs a number "no" and a string "word"`)
    }
    if (typeof reason !== 'string' || reason.trim() === '') {
      throw new DataError(`${where}: every override needs a "reason"`)
    }
    const entries = Object.entries(set)
    if (entries.length === 0 || entries.some(([key]) => !SETTABLE.includes(key))) {
      throw new DataError(`${where}: "set" may only change ${SETTABLE.join(', ')}`)
    }
    for (const [key, value] of entries) {
      const isList = Array.isArray(value) && value.every((item) => typeof item === 'string')
      if (
        key === 'also'
          ? !isList
          : typeof value !== 'string' || (value === '' && ['speech', 'exampleMark'].includes(key))
      ) {
        throw new DataError(`${where}: "set.${key}" has the wrong type`)
      }
    }
    return {
      match: { no: match.no, word: match.word },
      set,
      reason,
    }
  })
}

const labelOf = (override: NumberedOverride) =>
  `override for no ${String(override.match.no)} ("${override.match.word}")`

/** True if the override corrects the source itself, not only a generated form. */
const changesSource = (override: NumberedOverride) =>
  Object.keys(override.set).some((key) => SOURCE_KEYS.includes(key))

/** Replace generated forms where an override says so. One that changes nothing fails. */
function overrideForms(forms: Forms, override: NumberedOverride): Forms {
  const { display = forms.display, also = forms.also, speech } = override.set
  // A new display form is read by the same rules, unless the speech is given too.
  const result = {
    display,
    also,
    speech: speech ?? (display === forms.display ? forms.speech : spokenText(display)),
  }
  if (JSON.stringify(result) === JSON.stringify(forms)) {
    throw new DataError(`${labelOf(override)} changes nothing: the rules already give this`)
  }
  return result
}

/** Apply the corrections. One that finds no row, or changes nothing, fails the build. */
export function applyNumberedOverrides(
  rows: readonly NumberedRow[],
  overrides: readonly NumberedOverride[],
  fileName = 'the source file',
): { rows: NumberedRow[]; applied: AppliedOverride[] } {
  const result = rows.map((row) => ({ ...row }))
  const applied: AppliedOverride[] = []
  for (const override of overrides) {
    const target = result.find((row) => row.no === override.match.no)
    const label = labelOf(override)
    if (target?.word !== override.match.word) {
      throw new DataError(`${label} matches no row of ${fileName}`)
    }
    if (!changesSource(override)) {
      // Applied to the generated forms, once they exist.
      const { no, word, pos, sense } = target
      applied.push({ override, before: { no, word, pos, sense } })
      continue
    }
    const before = { no: target.no, word: target.word, pos: target.pos, sense: target.sense }
    const { pos = target.pos, sense = target.sense } = override.set
    if (pos === target.pos && sense === target.sense) {
      throw new DataError(`${label} changes nothing: the source may have been fixed`)
    }
    target.pos = pos
    target.sense = sense
    applied.push({ override, before })
  }
  return { rows: result, applied }
}

const CANONICAL = PARTS_OF_SPEECH.filter((pos) => pos !== 'phrase')
const isCanonical = (value: string): value is PartOfSpeech =>
  (CANONICAL as readonly string[]).includes(value)

/**
 * "noun" -> ["noun"], "adverb, preposition" -> both. No part of speech on a
 * multi-word entry means a phrase or phrasal verb. Anything else is an error,
 * to be corrected in the overrides rather than guessed.
 */
export function numberedPos(raw: string, word: string): PartOfSpeech[] | { problem: string } {
  if (raw === '') {
    return /\s/.test(word)
      ? ['phrase']
      : { problem: 'a single word with no part of speech (add an override)' }
  }
  const parts = raw.split(',').map((part) => part.trim().toLowerCase())
  // "phrase" says what an empty cell says for a multi-word entry; a single word is never one.
  if (parts.length === 1 && parts[0] === 'phrase') {
    return /\s/.test(word) ? ['phrase'] : { problem: '"phrase" on a single word' }
  }
  const unknown = parts.find((part) => !isCanonical(part))
  if (unknown !== undefined) return { problem: `unknown part of speech "${unknown}"` }
  return [...new Set(parts as PartOfSpeech[])]
}

/** The whole pipeline: parse, correct, check parts of speech, number. */
export function buildNumberedCsv(
  text: string,
  overrides: readonly NumberedOverride[],
  options: NumberedCsvOptions,
): NumberedBuild {
  const parsed = parseNumberedCsv(text, options.fileName, options.layout)
  const { rows, applied } = applyNumberedOverrides(parsed.rows, overrides, options.fileName)
  const invalid = [...parsed.invalid]
  const entries: VocabEntry[] = []
  const translations: Record<string, TranslationEntry> = {}

  for (const row of [...rows].sort((a, b) => a.no - b.no)) {
    const word = cleanWord(row.word)
    const pos = numberedPos(row.pos, word)
    if ('problem' in pos) {
      invalid.push({
        list: options.list,
        row: row.row,
        reason: pos.problem,
        fields: { no: String(row.no), word: row.word, pos: row.pos, sense: row.sense },
      })
      continue
    }
    const id = numberedId(options.idPrefix, row.no)
    // The span to highlight: found from the sentence, unless an override gives it.
    let exampleMark: string | undefined
    if (row.exampleEn !== undefined) {
      const found = generateMark(row.exampleEn, word)
      const given = applied.find(
        ({ override }) => override.match.no === row.no && override.set.exampleMark !== undefined,
      )?.override
      if (given?.set.exampleMark !== undefined && given.set.exampleMark === found) {
        throw new DataError(`${labelOf(given)} changes nothing: the rules already give this`)
      }
      exampleMark = given?.set.exampleMark ?? found
      if (exampleMark === undefined || splitByMark(row.exampleEn, exampleMark) === undefined) {
        invalid.push({
          list: options.list,
          row: row.row,
          reason: `the example does not use "${word}" (or the highlighted span is not in it)`,
          fields: { no: String(row.no), word: row.word, example_en: row.exampleEn },
        })
        continue
      }
    }
    const forms = applied
      .filter(({ override, before }) => {
        const { display, also, speech } = override.set
        return before.no === row.no && [display, also, speech].some((value) => value !== undefined)
      })
      .reduce((current, { override }) => overrideForms(current, override), formsOf(word))
    entries.push({
      id,
      word,
      pos,
      posRaw: row.pos,
      ...(row.level === undefined ? {} : { level: row.level }),
      list: options.list,
      ...(row.sense === '' ? {} : { sense: row.sense }),
      ...(forms.display === word ? {} : { display: forms.display }),
      ...(forms.also.length === 0 ? {} : { also: forms.also }),
      ...(forms.speech === forms.display ? {} : { speech: forms.speech }),
      ...(row.note === undefined ? {} : { reviewNote: row.note }),
      flags: [],
    })
    translations[id] = {
      thai: row.thai,
      verified: false,
      ...(row.exampleEn === undefined ? {} : { exampleEn: row.exampleEn }),
      ...(row.exampleTh === undefined ? {} : { exampleTh: row.exampleTh }),
      ...(exampleMark === undefined ? {} : { exampleMark }),
    }
  }

  return {
    entries,
    translations,
    invalid: invalid.map((row) => ({ ...row, list: options.list })),
    applied,
    rowsRead: parsed.rowsRead,
    sources: [...new Set(rows.map((row) => row.source))].filter((source) => source !== '').sort(),
    ignored: parsed.ignored,
  }
}

const cell = (value: string) => value.replaceAll('|', '\\|')

/** The report of one pack. Deterministic: no timestamps. */
export function buildNumberedReport(
  result: NumberedBuild,
  options: NumberedCsvOptions & { title: string },
): string {
  const out: string[] = [`# Data pack: ${options.title}`, '']
  const table = (header: string[], rows: string[][]) => {
    out.push(
      `| ${header.join(' | ')} |`,
      `| ${header.map(() => '---').join(' | ')} |`,
      ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
      '',
    )
  }
  table(
    ['File', 'Rows read', 'Invalid rows', 'Entries output', 'With a sense', 'Phrases'],
    [
      [
        options.fileName,
        String(result.rowsRead),
        String(result.invalid.length),
        String(result.entries.length),
        String(result.entries.filter((entry) => entry.sense !== undefined).length),
        String(result.entries.filter((entry) => entry.pos.includes('phrase')).length),
      ],
    ],
  )
  out.push(
    `${result.sources.length === 0 ? '' : `Source: ${result.sources.join('; ')}. `}Ids are \`${options.idPrefix}-<no>\`, from the file's \`no\` column; the Thai comes from the file and is never marked verified.`,
    '',
    `## Overrides (${String(result.applied.length)})`,
    '',
  )
  if (result.applied.length === 0) out.push('None.', '')
  else {
    table(
      ['no', 'word', 'pos before', 'sense before', 'set', 'reason'],
      result.applied.map(({ override, before }) => [
        String(before.no),
        before.word,
        before.pos,
        before.sense,
        JSON.stringify(override.set),
        override.reason,
      ]),
    )
  }
  if (result.ignored.length > 0) {
    out.push(`## Cells left out (${String(result.ignored.length)})`, '')
    table(
      ['no', 'word', 'column', 'value', 'why'],
      result.ignored.map((cell) => [String(cell.no), cell.word, cell.column, cell.value, cell.why]),
    )
  }
  if (result.invalid.length > 0) {
    out.push(`## Invalid rows (${String(result.invalid.length)})`, '')
    table(
      ['data row', 'reason', 'fields'],
      result.invalid.map((row) => [String(row.row), row.reason, JSON.stringify(row.fields)]),
    )
  }
  return out.join('\n')
}
