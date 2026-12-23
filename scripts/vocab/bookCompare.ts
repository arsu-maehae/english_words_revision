/**
 * The idiom pack's own definitions and examples against the private source
 * (never published), read from the two CSV texts. Shared by `npm run idioms:check`
 * and the guard in scripts/noPrivateData.test.ts. Nothing here holds any of the
 * private text: it only compares what it is given.
 */
import Papa from 'papaparse'
import { compareWithBook, type BookText, type OverlapReport, type OwnText } from './bookOverlap.ts'

export interface IdiomComparison {
  ownRows: number
  bookRows: number
  own: OwnText[]
  book: BookText[]
  report: OverlapReport
}

const readRows = (text: string) =>
  Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
  }).data

/** Compare `source.csv` (meaning_en, example_en) with the private file (meaning_en, example). */
export function compareIdiomCsv(ourText: string, bookText: string): IdiomComparison {
  const ownRows = readRows(ourText)
  const bookRows = readRows(bookText)
  const own: OwnText[] = ownRows.flatMap((row) =>
    (['meaning_en', 'example_en'] as const).map((field) => ({
      id: `no ${row.no ?? '?'}`,
      headword: row.idiom ?? '',
      field,
      text: row[field] ?? '',
    })),
  )
  const book: BookText[] = bookRows.flatMap((row) =>
    (['meaning_en', 'example'] as const).map((field) => ({
      id: `no ${row.no ?? '?'}`,
      headword: row.idiom ?? '',
      field,
      text: row[field] ?? '',
    })),
  )
  return {
    ownRows: ownRows.length,
    bookRows: bookRows.length,
    own,
    book,
    report: compareWithBook(own, book),
  }
}
