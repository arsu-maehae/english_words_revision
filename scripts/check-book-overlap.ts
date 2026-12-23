/**
 * `npm run idioms:check`: compare the idiom pack's own definitions and examples
 * with the private source file (data/private/book-idioms.csv, never published)
 * and fail if any is identical to it or shares a run of 6 or more words with it.
 * Both files are local, so where one is missing this does nothing (and says so).
 *
 *   npm run idioms:check [-- <our source.csv> <private csv>]
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { closeDefinitions, MAX_SHARED_RUN } from './vocab/bookOverlap.ts'
import { compareIdiomCsv } from './vocab/bookCompare.ts'

const root = path.resolve(import.meta.dirname, '..')
const [oursArg, bookArg] = process.argv.slice(2)
const ours = path.resolve(root, oursArg ?? 'data/local/idioms/source.csv')
const theirs = path.resolve(root, bookArg ?? 'data/private/book-idioms.csv')

if (!existsSync(ours) || !existsSync(theirs)) {
  console.log(
    `idioms:check skipped: ${existsSync(ours) ? '' : ours} ${existsSync(theirs) ? '' : theirs} not found`,
  )
} else {
  const { ownRows, bookRows, own, book, report } = compareIdiomCsv(
    readFileSync(ours, 'utf8'),
    readFileSync(theirs, 'utf8'),
  )
  console.log(
    `idioms:check: ${String(ownRows)} of our rows against ${String(bookRows)} private rows; longest shared run ${String(report.maxRun)} word(s) (fails at ${String(MAX_SHARED_RUN)}); ${String(report.failures.length)} failure(s)`,
  )
  for (const f of report.failures) {
    console.log(
      `  FAIL ${f.id} ${f.field} ~ ${f.againstField} of ${f.against}: ${f.identical ? 'identical' : `${String(f.run)} words`}`,
    )
  }
  const near = report.overlaps.filter((o) => !report.failures.includes(o) && o.run >= 4)
  for (const o of near) {
    console.log(
      `  note ${o.id} ${o.field} ~ ${o.againstField} of ${o.against}: ${String(o.run)} words ("${o.words}")`,
    )
  }
  // Same entry: a definition that is the source's with a word or two changed.
  for (const c of closeDefinitions(own, book)) {
    console.log(`  close ${c.id}: "${c.own}" ~ "${c.book}"`)
  }
  if (report.failures.length > 0) process.exitCode = 1
}
