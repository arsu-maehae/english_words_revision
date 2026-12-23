/**
 * The span to highlight in a data pack's example sentence, found with the same
 * word rule the card falls back on (`headwordPattern`, src/lib/review/highlight.ts)
 * and the form check of `npm run examples:check`.
 */
import { headwordPattern } from '../../src/lib/review/highlight.ts'
import { IRREGULAR, isFormOf, requiredWords } from './checkExamples.ts'
import { variantsOf } from './forms.ts'

const escapeRegExp = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The spans of `example` that are the words of one variant, in order, or undefined. */
function spansOf(example: string, variant: string): { start: number; end: number }[] | undefined {
  const spans: { start: number; end: number }[] = []
  let from = 0
  // The words a sentence must use: "one's", "sb" and "(optional)" words are left out,
  // and a choice such as "dis/appear" is found as either.
  for (const choices of requiredWords(variant)) {
    let best: RegExpExecArray | undefined
    for (const token of choices) {
      // The regular endings the card uses, the forms that no ending gives (was, bit), and
      // the stem the form check accepts ("making" for "make", "tried" for "try").
      const irregular = (IRREGULAR[token] ?? '').split(' ').filter((form) => form !== '')
      const stem = token.length >= 4 ? token.replace(/(?:is|e|y)$/, '') : ''
      // A short word doubles its last letter before an ending: "nip" -> "nipped".
      const doubled =
        token.length <= 3
          ? [`${escapeRegExp(token)}${escapeRegExp(token.slice(-1))}(?:ed|ing)`]
          : []
      const stemPattern = stem === '' ? doubled : [`${escapeRegExp(stem)}[\\p{L}'’-]{0,5}`]
      const regex = new RegExp(
        `(?<![\\p{L}\\p{N}])(?:${[headwordPattern(token), ...irregular, ...stemPattern].join('|')})(?![\\p{L}\\p{N}])`,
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
      if (found !== undefined && (best === undefined || found.index < best.index)) best = found
    }
    if (best === undefined) return undefined
    spans.push({ start: best.index, end: best.index + best[0].length })
    from = best.index + best[0].length
  }
  return spans.length === 0 ? undefined : spans
}

/**
 * The words of `example` that are the headword, as written there, in order.
 * One span when the headword's words stand together ("alpine lakes"), several
 * joined with " ... " when other words come between ("put ... off"). The one or two
 * words that fill a possessive slot stay inside the span ("air her dirty laundry").
 * A headword with variants ("a; b") is taken by the first variant the sentence
 * uses. Undefined if the sentence uses none. Only the first occurrence is
 * taken, so the mark names one place.
 */
export function generateMark(example: string, headword: string): string | undefined {
  for (const variant of variantsOf(headword)) {
    const spans = spansOf(example, variant)
    if (spans === undefined) continue
    // A possessive or "oneself" slot is filled by a word or two ("at his beck and call",
    // "beside himself"), which the highlight takes in, so its words stand together.
    const slot = /\b(?:one's|sb's|your|oneself)\b/.test(variant)
    const filler = (gap: string) =>
      /^\s*$/.test(gap) ||
      (slot && /^[\p{L}\s'’-]+$/u.test(gap) && gap.trim().split(/\s+/).length <= 2)
    const merged: { start: number; end: number }[] = []
    for (const span of spans) {
      const last = merged.at(-1)
      if (last !== undefined && filler(example.slice(last.end, span.start))) last.end = span.end
      else merged.push({ ...span })
    }
    // "beside oneself" ends with its slot: take the word after it ("beside himself").
    const last = merged.at(-1)
    const trailing = /\boneself\s*$/.test(variant)
      ? /^\s+[\p{L}'’-]+/u.exec(example.slice(last?.end ?? 0))
      : null
    if (last !== undefined && trailing !== null) last.end += trailing[0].length
    return merged.map((s) => example.slice(s.start, s.end)).join(' ... ')
  }
  return undefined
}
