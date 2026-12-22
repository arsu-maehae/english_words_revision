/**
 * The span to highlight in a data pack's example sentence, found with the same
 * word rule the card falls back on (`headwordPattern`, src/lib/review/highlight.ts)
 * and the form check of `npm run examples:check`.
 */
import { headwordPattern } from '../../src/lib/review/highlight.ts'
import { isFormOf } from './checkExamples.ts'

/**
 * The words of `example` that are the headword, as written there, in order.
 * One span when the headword's words stand together ("alpine lakes"), several
 * joined with " ... " when other words come between. Undefined if the sentence
 * does not use the headword. Only the first occurrence is taken, so the mark
 * names one place.
 */
export function generateMark(example: string, headword: string): string | undefined {
  const spans: { start: number; end: number }[] = []
  let from = 0
  for (const token of headword.toLowerCase().split(/\s+/).filter(Boolean)) {
    const regex = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${headwordPattern(token)})(?![\\p{L}\\p{N}])`,
      'giu',
    )
    regex.lastIndex = from
    // The word itself wins over a form of it, so "fore" is not found in "forest".
    let found: RegExpExecArray | undefined
    let form: RegExpExecArray | undefined
    for (let match = regex.exec(example); match !== null; match = regex.exec(example)) {
      const word = match[0].toLowerCase()
      if (word === token) {
        found = match
        break
      }
      if (form === undefined && isFormOf(word, token)) form = match
    }
    found ??= form
    if (found === undefined) return undefined
    spans.push({ start: found.index, end: found.index + found[0].length })
    from = found.index + found[0].length
  }
  const merged: { start: number; end: number }[] = []
  for (const span of spans) {
    const last = merged.at(-1)
    if (last !== undefined && /^\s*$/.test(example.slice(last.end, span.start))) last.end = span.end
    else merged.push({ ...span })
  }
  return merged.length === 0
    ? undefined
    : merged.map((s) => example.slice(s.start, s.end)).join(' ... ')
}
