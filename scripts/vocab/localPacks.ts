/**
 * Data packs: extra word lists built from `data/local/<id>/`. A pack is
 * private (ignored by git) unless it is published on purpose (docs/local-packs.md).
 *
 * A pack is a folder `data/local/<id>/` holding a `pack.json` that says how to
 * read it, and its source files. `npm run build:vocab` builds each into
 * `src/data/local/<id>/pack.json` (which the app picks up) and a report in
 * `data/reports/local/<id>.md`. With no `data/local/` nothing happens.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { PACK_FORMAT, type LocalPack } from '../../src/lib/packs/types.ts'
import { validatePack } from '../../src/lib/packs/validatePack.ts'
import { splitByMark } from '../../src/lib/review/highlight.ts'
import type { TranslationEntry } from '../../src/types/translation.ts'
import { LEVELS, type Level } from '../../src/types/vocab.ts'
import { DataError } from './errors.ts'
import {
  buildNumberedCsv,
  buildNumberedReport,
  parseNumberedOverrides,
  type CsvLayout,
  type NumberedCsvOptions,
} from './numberedCsv.ts'

/** The `pack.json` of a pack folder. */
export const PACK_FORMATS = [
  'numbered-csv',
  'numbered-csv-examples',
  'numbered-csv-idioms',
] as const
export type PackFormat = (typeof PACK_FORMATS)[number]

/** The file layout a format reads. */
const layoutOf = (format: PackFormat): CsvLayout =>
  format === 'numbered-csv' ? 'classic' : format === 'numbered-csv-idioms' ? 'idioms' : 'examples'

export interface PackConfig {
  format: PackFormat
  id: string
  list: string
  listLabel: string
  idPrefix: string
  /** The CSV, relative to the pack folder. */
  source: string
  /** The corrections, relative to the pack folder. Optional. */
  overrides?: string
  /** Example sentences by entry id, relative to the pack folder. Optional. */
  examples?: string
  /** When set, the build fails if the file has another number of data rows. */
  expectedRows?: number
  /** `levels` left out: the deck is every entry of the list (a list with no levels). */
  deck: { id: string; name: string; levels?: Level[] }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function parsePackConfig(json: unknown, folder: string): PackConfig {
  const where = `data/local/${folder}/pack.json`
  if (!isRecord(json)) throw new DataError(`${where} must be an object`)
  const text = (key: string): string => {
    const value = json[key]
    if (typeof value !== 'string' || value === '')
      throw new DataError(`${where}: "${key}" is missing`)
    return value
  }
  const format = PACK_FORMATS.find((name) => name === json.format)
  if (format === undefined) {
    throw new DataError(`${where}: "format" must be one of ${PACK_FORMATS.join(', ')}`)
  }
  const id = text('id')
  if (id !== folder || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    throw new DataError(`${where}: "id" must be "${folder}", the folder name, in lowercase`)
  }
  const deck = json.deck
  if (
    !isRecord(deck) ||
    typeof deck.id !== 'string' ||
    typeof deck.name !== 'string' ||
    (deck.levels !== undefined &&
      !(
        Array.isArray(deck.levels) &&
        deck.levels.every((level: unknown) => (LEVELS as readonly unknown[]).includes(level))
      ))
  ) {
    throw new DataError(`${where}: "deck" needs an "id" and a "name", and its "levels" if any`)
  }
  const { expectedRows, overrides, examples } = json
  if (expectedRows !== undefined && typeof expectedRows !== 'number') {
    throw new DataError(`${where}: "expectedRows" must be a number`)
  }
  if (overrides !== undefined && typeof overrides !== 'string') {
    throw new DataError(`${where}: "overrides" must be a file name`)
  }
  if (examples !== undefined && typeof examples !== 'string') {
    throw new DataError(`${where}: "examples" must be a file name`)
  }
  return {
    format,
    id,
    list: text('list'),
    listLabel: text('listLabel'),
    idPrefix: text('idPrefix'),
    source: text('source'),
    ...(overrides === undefined ? {} : { overrides }),
    ...(examples === undefined ? {} : { examples }),
    ...(expectedRows === undefined ? {} : { expectedRows }),
    deck: {
      id: deck.id,
      name: deck.name,
      ...(deck.levels === undefined ? {} : { levels: deck.levels as Level[] }),
    },
  }
}

const EXAMPLE_KEYS = ['exampleEn', 'exampleTh', 'exampleMark'] as const

/**
 * Put each entry's example beside its Thai. The sentences live in their own
 * file so that they can be rewritten without touching the source.
 */
function addExamples(
  translations: Record<string, TranslationEntry>,
  json: unknown,
  packId: string,
): Record<string, TranslationEntry> {
  const fail = (problem: string) => {
    throw new DataError(`pack "${packId}": ${problem}`)
  }
  if (!isRecord(json)) return fail('the examples file must be an object keyed by id')
  const result = { ...translations }
  for (const [id, example] of Object.entries(json)) {
    const translation = translations[id]
    if (translation === undefined) return fail(`an example for "${id}", which is not in the pack`)
    if (!isRecord(example)) return fail(`the example of "${id}" is not an object`)
    const added: Partial<TranslationEntry> = {}
    for (const [key, value] of Object.entries(example)) {
      const known = EXAMPLE_KEYS.find((name) => name === key)
      if (known === undefined || typeof value !== 'string' || value === '') {
        return fail(`the example of "${id}" has a bad "${key}"`)
      }
      added[known] = value
    }
    const { exampleEn = '', exampleMark } = added
    if (exampleMark !== undefined && splitByMark(exampleEn, exampleMark) === undefined) {
      return fail(`"${id}": "${exampleMark}" is not in its example`)
    }
    result[id] = { ...translation, ...added }
  }
  return result
}

export interface BuiltPack {
  pack: LocalPack
  report: string
}

/** Build one pack from its config and the text of its files. Pure. */
export function buildPack(
  config: PackConfig,
  files: { source: string; overrides?: unknown; examples?: unknown },
): BuiltPack {
  const options: NumberedCsvOptions = {
    fileName: config.source,
    list: config.list,
    idPrefix: config.idPrefix,
    layout: layoutOf(config.format),
  }
  const overrides = files.overrides === undefined ? [] : parseNumberedOverrides(files.overrides)
  const built = buildNumberedCsv(files.source, overrides, options)
  const report = buildNumberedReport(built, { ...options, title: config.id })
  if (built.invalid.length > 0) {
    const first = built.invalid[0]
    throw new DataError(
      `pack "${config.id}": ${String(built.invalid.length)} invalid row(s), the first is row ${String(first?.row)}: ${first?.reason ?? ''}. See data/reports/local/${config.id}.md`,
      { cause: new Error(report) },
    )
  }
  if (config.expectedRows !== undefined && built.rowsRead !== config.expectedRows) {
    throw new DataError(
      `pack "${config.id}": expected ${String(config.expectedRows)} data rows but found ${String(built.rowsRead)}`,
    )
  }
  const translations =
    files.examples === undefined
      ? built.translations
      : addExamples(built.translations, files.examples, config.id)
  const pack = validatePack({
    format: PACK_FORMAT,
    id: config.id,
    list: config.list,
    listLabel: config.listLabel,
    decks: [
      {
        id: config.deck.id,
        name: config.deck.name,
        filter: {
          list: config.list,
          ...(config.deck.levels === undefined ? {} : { levels: config.deck.levels }),
        },
      },
    ],
    vocab: built.entries,
    translations,
  })
  return { pack, report }
}

export interface PackBuildSummary {
  id: string
  entries: number
}

/**
 * Build every pack under `<root>/data/local/`. Returns what was built; an
 * empty list, with nothing written, when there are no packs.
 */
export function buildLocalPacks(root: string): PackBuildSummary[] {
  const localDir = path.join(root, 'data', 'local')
  if (!existsSync(localDir)) return []
  const summary: PackBuildSummary[] = []
  const folders = readdirSync(localDir, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(path.join(localDir, entry.name, 'pack.json')),
    )
    .map((entry) => entry.name)
    .sort()
  const ids = new Set<string>()
  for (const folder of folders) {
    const dir = path.join(localDir, folder)
    const readText = (file: string) => readFileSync(path.join(dir, file), 'utf8')
    const config = parsePackConfig(JSON.parse(readText('pack.json')) as unknown, folder)
    if (ids.has(config.deck.id))
      throw new DataError(`two packs have the deck id "${config.deck.id}"`)
    ids.add(config.deck.id)
    const { pack, report } = buildPack(config, {
      source: readText(config.source),
      ...(config.overrides === undefined
        ? {}
        : { overrides: JSON.parse(readText(config.overrides)) as unknown }),
      ...(config.examples === undefined
        ? {}
        : { examples: JSON.parse(readText(config.examples)) as unknown }),
    })
    const out = path.join(root, 'src', 'data', 'local', folder)
    mkdirSync(out, { recursive: true })
    writeFileSync(path.join(out, 'pack.json'), `${JSON.stringify(pack, null, 2)}\n`, 'utf8')
    const reports = path.join(root, 'data', 'reports', 'local')
    mkdirSync(reports, { recursive: true })
    writeFileSync(path.join(reports, `${folder}.md`), `${report}\n`, 'utf8')
    summary.push({ id: config.id, entries: pack.vocab.length })
  }
  return summary
}
