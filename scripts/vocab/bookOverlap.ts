/**
 * Checks that our own definitions and examples are not the private source's:
 * no text of ours may be identical to one of its texts, or share a run of
 * MAX_SHARED_RUN words or more with any of them, in any entry. The idiom
 * headwords themselves (ours and theirs) are left out of the comparison.
 */
import { longestSharedRun, maskHeadword, wordsOf } from './bookText.ts'

/** A run this long, or longer, fails the check. */
export const MAX_SHARED_RUN = 6

export interface OwnText {
  id: string
  headword: string
  field: string
  text: string
}

export interface BookText {
  id: string
  headword: string
  field: string
  text: string
}

export interface Overlap {
  id: string
  field: string
  against: string
  againstField: string
  /** Words in the longest shared run (headwords left out). */
  run: number
  words: string
  identical: boolean
}

export interface OverlapReport {
  /** The longest run found for each of our texts that shares at least two words. */
  overlaps: Overlap[]
  /** Those that fail: identical, or a run of MAX_SHARED_RUN words or more. */
  failures: Overlap[]
  maxRun: number
}

const joined = (tokens: readonly string[]) => tokens.join(' ')

/** Compare every one of our texts with every one of the private source's. */
export function compareWithBook(own: readonly OwnText[], book: readonly BookText[]): OverlapReport {
  // Words seen in two or more positions in a row, to skip pairs that share nothing.
  const bookTokens = book.map((item) => maskHeadword(wordsOf(item.text), item.headword))
  const pairIndex = new Map<string, number[]>()
  bookTokens.forEach((tokens, index) => {
    for (let i = 0; i + 1 < tokens.length; i += 1) {
      if (tokens[i] === '\0' || tokens[i + 1] === '\0') continue
      const key = `${tokens[i] ?? ''} ${tokens[i + 1] ?? ''}`
      const list = pairIndex.get(key)
      if (list === undefined) pairIndex.set(key, [index])
      else if (list.at(-1) !== index) list.push(index)
    }
  })
  const exact = new Map<string, number>()
  book.forEach((item, index) => exact.set(joined(wordsOf(item.text)), index))

  const overlaps: Overlap[] = []
  for (const item of own) {
    const plain = wordsOf(item.text)
    const tokens = maskHeadword(plain, item.headword)
    const candidates = new Set<number>()
    for (let i = 0; i + 1 < tokens.length; i += 1) {
      for (const index of pairIndex.get(`${tokens[i] ?? ''} ${tokens[i + 1] ?? ''}`) ?? []) {
        candidates.add(index)
      }
    }
    const same = exact.get(joined(plain))
    let best: Overlap | undefined
    for (const index of candidates) {
      const other = book[index]
      if (other === undefined) continue
      const shared = longestSharedRun(tokens, bookTokens[index] ?? [])
      if (best === undefined || shared.length > best.run) {
        best = {
          id: item.id,
          field: item.field,
          against: other.id,
          againstField: other.field,
          run: shared.length,
          words: shared.words.join(' '),
          identical: false,
        }
      }
    }
    if (same !== undefined) {
      const other = book[same]
      best = {
        id: item.id,
        field: item.field,
        against: other?.id ?? '',
        againstField: other?.field ?? '',
        run: plain.length,
        words: plain.join(' '),
        identical: true,
      }
    }
    if (best !== undefined && best.run >= 2) overlaps.push(best)
  }
  overlaps.sort((a, b) => b.run - a.run || a.id.localeCompare(b.id))
  return {
    overlaps,
    failures: overlaps.filter((overlap) => overlap.identical || overlap.run >= MAX_SHARED_RUN),
    maxRun: overlaps.reduce((max, overlap) => Math.max(max, overlap.run), 0),
  }
}

const STOP = new Set([
  'a',
  'an',
  'the',
  'of',
  'to',
  'or',
  'and',
  'in',
  'for',
  'with',
  'on',
  'at',
  'by',
  'is',
  'be',
])

/**
 * A definition of ours that is the same as the source's for the same entry in
 * all but a word or two: most of its meaningful words are also in the source's.
 * Advice, not a failure: a person reads these and rewrites them.
 */
export function closeDefinitions(
  own: readonly OwnText[],
  book: readonly BookText[],
  ratio = 0.6,
): { id: string; own: string; book: string; shared: number }[] {
  const byId = new Map(
    book.filter((item) => item.field === 'meaning_en').map((item) => [item.id, item.text]),
  )
  const close: { id: string; own: string; book: string; shared: number }[] = []
  for (const item of own) {
    const theirs = byId.get(item.id)
    if (item.field !== 'meaning_en' || theirs === undefined) continue
    const mine = wordsOf(item.text).filter((word) => !STOP.has(word))
    const other = new Set(wordsOf(theirs))
    const shared = mine.filter((word) => other.has(word)).length
    if (mine.length > 0 && shared >= 2 && shared / mine.length >= ratio) {
      close.push({ id: item.id, own: item.text, book: theirs, shared })
    }
  }
  return close
}
