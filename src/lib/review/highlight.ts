export interface TextPart {
  text: string
  /** True for the headword (or an inflection of it) inside an example. */
  highlight: boolean
}

const escapeRegExp = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** What `base`, one lower-case word of a headword, may look like in a sentence (the rule below). */
export const headwordPattern = (base: string): string =>
  base.length >= 4
    ? `${escapeRegExp(base.slice(0, 4))}[\\p{L}\\p{M}'’-]*`
    : `(?:${escapeRegExp(base)}(?:s|es|ed|d|ing)?${base.endsWith('e') ? `|${escapeRegExp(base.slice(0, -1))}ing` : ''})`

/**
 * Split an example sentence into plain and highlighted parts, highlighting the
 * headword or an inflection of it. Same idea as the translation checker:
 * - a headword of 4+ letters matches any word that starts with its first four
 *   letters ("abandon" -> "abandoned", "cry" is short, see below);
 * - a shorter headword matches as a whole word, with a common ending allowed
 *   ("kid" -> "kids", "use" -> "uses"/"used"/"using", "ski" -> "skis").
 * A headword with several words ("look after") or variants ("a, an") uses the
 * first word of each. Irregular forms (go/went) are not understood, so such a
 * sentence is simply not highlighted. Matching is case-insensitive.
 */
export function splitByHeadword(text: string, headword: string): TextPart[] {
  const patterns = headword
    .split(',')
    .map((variant) => variant.trim().toLowerCase().split(/\s+/)[0] ?? '')
    .filter((base) => base !== '')
    .map(headwordPattern)
  if (patterns.length === 0) return text === '' ? [] : [{ text, highlight: false }]

  const regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${patterns.join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  const parts: TextPart[] = []
  let last = 0
  for (const match of text.matchAll(regex)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), highlight: false })
    parts.push({ text: match[0], highlight: true })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), highlight: false })
  return parts
}

/**
 * Highlight exactly the words named by `mark`: one span, or several that are
 * apart in the sentence, joined with " ... " ("put ... off"). Each is taken as
 * whole words, in order. Undefined if any of them is not in the text.
 */
export function splitByMark(text: string, mark: string): TextPart[] | undefined {
  const segments = markSegments(mark)
  if (segments.length === 0) return undefined
  const parts: TextPart[] = []
  let last = 0
  for (const segment of segments) {
    const regex = wholeWords(segment)
    regex.lastIndex = last
    const match = regex.exec(text)
    if (!match) return undefined
    if (match.index > last) parts.push({ text: text.slice(last, match.index), highlight: false })
    parts.push({ text: match[0], highlight: true })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), highlight: false })
  return parts
}

export const markSegments = (mark: string): string[] =>
  mark
    .split(/\s*(?:\.\.\.|…)\s*/)
    .map((segment) => segment.trim())
    .filter((segment) => segment !== '')

/** `segment` where it is not part of a longer word. Global, so it can start anywhere. */
export const wholeWords = (segment: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(segment)}(?![\\p{L}\\p{N}])`, 'giu')

/**
 * The parts of an example to show: the stored span when it is in the sentence,
 * otherwise whatever matches the headword.
 */
export function highlightExample(text: string, headword: string, mark?: string): TextPart[] {
  return (
    (mark === undefined ? undefined : splitByMark(text, mark)) ?? splitByHeadword(text, headword)
  )
}
