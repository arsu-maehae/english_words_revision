/**
 * Draw a sample of translations for a person to check. Pure: the caller reads
 * and writes the files.
 *
 * Each word gets a fixed rank from the seed and its id, and a group takes its
 * lowest ranks. So the same seed gives the same sheet, and verifying some words
 * replaces only those: the rest of the sheet stays.
 */
import { createHash } from 'node:crypto'
import { BUILT_IN_DECKS } from '../../src/lib/decks/builtInDecks.ts'
import { matchesDeckFilter } from '../../src/lib/decks/matchesDeckFilter.ts'
import type { TranslationEntry, TranslationMap } from '../../src/types/translation.ts'
import type { VocabEntry } from '../../src/types/vocab.ts'

export const DEFAULT_SEED = 1
export const DEFAULT_PER_GROUP = 20
/** Extra words with several meanings: an example may show a later one. */
export const EXTRA_COUNT = 30
export const EXTRA_TITLE = 'Extra: words with 2 or 3 meanings'

export interface SampleRow {
  entry: VocabEntry
  translation: TranslationEntry
}

export interface SampleGroup {
  title: string
  rows: SampleRow[]
}

/** How many meanings a `thai` field lists. Notes in parentheses may hold commas. */
export function meaningCount(thai: string): number {
  return thai
    .replace(/\([^()]*\)/g, '')
    .split(',')
    .filter((meaning) => meaning.trim() !== '').length
}

const rank = (key: string) => createHash('sha256').update(key).digest('hex')

/** `count` rows picked by rank, listed in vocabulary order. */
function pick(rows: readonly SampleRow[], salt: string, count: number): SampleRow[] {
  const chosen = new Set(
    rows
      .map((row) => ({ row, at: rank(`${salt}:${row.entry.id}`) }))
      .sort((a, b) => (a.at < b.at ? -1 : 1))
      .slice(0, count)
      .map(({ row }) => row),
  )
  return rows.filter((row) => chosen.has(row))
}

export function drawSample(
  vocab: readonly VocabEntry[],
  translations: TranslationMap,
  { seed = DEFAULT_SEED, perGroup = DEFAULT_PER_GROUP, extra = EXTRA_COUNT } = {},
): SampleGroup[] {
  // Only translations nobody has checked yet.
  const open: SampleRow[] = [...vocab]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .flatMap((entry) => {
      const translation = translations[entry.id]
      return translation === undefined || translation.verified ? [] : [{ entry, translation }]
    })

  const groups = BUILT_IN_DECKS.map(({ name, filter }) => ({
    title: name,
    rows: pick(
      open.filter(({ entry }) => matchesDeckFilter(entry, filter)),
      String(seed),
      perGroup,
    ),
  }))

  const taken = new Set(groups.flatMap((group) => group.rows.map((row) => row.entry.id)))
  const several = open.filter(({ entry, translation }) => {
    const meanings = meaningCount(translation.thai)
    return !taken.has(entry.id) && (meanings === 2 || meanings === 3)
  })
  return [...groups, { title: EXTRA_TITLE, rows: pick(several, `${String(seed)}:extra`, extra) }]
}

const REVIEW_COLUMNS = ['Meaning OK?', 'Example OK?', 'Sounds natural?']
const COLUMNS = ['id', 'word (pos, note)', 'Thai', 'exampleEn', 'exampleTh', ...REVIEW_COLUMNS]

const cell = (text: string) => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')
const line = (cells: readonly string[]) => `| ${cells.map(cell).join(' | ')} |`

export function formatSample(
  groups: readonly SampleGroup[],
  { seed, perGroup }: { seed: number; perGroup: number },
): string {
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0)
  const out = [
    '# Translation review sample',
    '',
    `Seed ${String(seed)}, ${String(perGroup)} per deck, ${String(total)} entries. Words already verified are left out.`,
    'Fill in the last three columns. See "Reviewing translations" in the README.',
  ]
  for (const { title, rows } of groups) {
    out.push('', `## ${title} (${String(rows.length)})`, '')
    out.push(line(COLUMNS), line(COLUMNS.map(() => '---')))
    for (const { entry, translation } of rows) {
      const about = [entry.posRaw, entry.note].filter(Boolean).join(', ')
      out.push(
        line([
          entry.id,
          `${entry.word} (${about})`,
          translation.thai,
          translation.exampleEn ?? '',
          translation.exampleTh ?? '',
          ...REVIEW_COLUMNS.map(() => ''),
        ]),
      )
    }
  }
  return `${out.join('\n')}\n`
}

/** Whether someone has written in the review columns of a sheet. */
export function hasAnswers(sheet: string): boolean {
  return sheet.split('\n').some((row) => {
    if (!/^\| \d{4}-/.test(row)) return false
    const cells = row
      .trim()
      .split(/(?<!\\)\|/)
      .slice(1, -1)
    return cells.slice(-REVIEW_COLUMNS.length).some((answer) => answer.trim() !== '')
  })
}
