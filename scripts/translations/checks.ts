/** Any Thai-block character (U+0E00 - U+0E7F). */
export const hasThaiCharacters = (text: string): boolean => /[\u0E00-\u0E7F]/.test(text)

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length

const escapeRegExp = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Simple sanity check that an English example uses the headword or an obvious
 * inflection of it. For each comma-separated variant ("a, an"), takes its first
 * word. A word of 4+ letters matches by its first 4 letters at the start of a
 * word in the example ("bank" matches "banks"). A shorter word must match
 * as a whole word. Case-insensitive. Irregular forms (go/went) are not
 * understood, so a flag is advice, not an error.
 */
export function exampleMentionsWord(word: string, example: string): boolean {
  const text = example.toLowerCase()
  return word.split(',').some((variant) => {
    const base = variant.trim().toLowerCase().split(/\s+/)[0] ?? ''
    if (base === '') return false
    const pattern =
      base.length >= 4
        ? `(?<![\\p{L}\\p{N}])${escapeRegExp(base.slice(0, 4))}`
        : `(?<![\\p{L}\\p{N}])${escapeRegExp(base)}(?![\\p{L}\\p{N}])`
    return new RegExp(pattern, 'u').test(text)
  })
}

/** Style problems from GUIDELINES.md Revisions 2 and 3. Advice only. */
export type StyleIssueCode =
  | 'multiple-notes'
  | 'note-not-at-end'
  | 'ellipsis-character'
  | 'particle-as-meaning'
  | 'too-many-meanings'
  | 'example-over-12-words'

export const MAX_MEANINGS = 3
export const SOFT_MAX_EXAMPLE_WORDS = 12

/** Bare particles that are not meanings of a word (Revision 2 rule a). */
const PARTICLES = new Set(['เลย', 'บ้าง', 'นะ', 'หรอก', 'สิ', 'ล่ะ', 'จ้ะ', 'จ๊ะ', 'ค่ะ', 'คะ', 'ครับ'])

/** Split on commas that are not inside parentheses. */
function splitItems(thai: string): string[] {
  const items: string[] = []
  let depth = 0
  let current = ''
  for (const char of thai) {
    if (char === '(') depth += 1
    if (char === ')') depth = Math.max(0, depth - 1)
    if (char === ',' && depth === 0) {
      items.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  items.push(current.trim())
  return items.filter((item) => item !== '')
}

const parenGroups = (text: string): string[] => text.match(/\([^)]*\)/g) ?? []

/**
 * Check the `thai` field (and optionally the English example) against the
 * style rules. Entries where every item carries its own parenthesis (the
 * kinship style, "ป้า (...), น้า (...)") are exempt from the note and
 * meaning-count rules.
 */
export function styleIssues(thai: string, exampleEn?: string): StyleIssueCode[] {
  const issues: StyleIssueCode[] = []
  const items = splitItems(thai)
  const perTermGlosses = items.length > 1 && items.every((item) => parenGroups(item).length > 0)

  if (!perTermGlosses) {
    const groups = parenGroups(thai)
    if (groups.length > 1) issues.push('multiple-notes')
    if (groups.length > 0 && !thai.trimEnd().endsWith(')')) issues.push('note-not-at-end')
    if (items.length > MAX_MEANINGS) issues.push('too-many-meanings')
  }
  if (thai.includes('\u2026') || exampleEn?.includes('\u2026') === true) {
    issues.push('ellipsis-character')
  }
  if (items.some((item) => PARTICLES.has(item.replace(/\([^)]*\)/g, '').trim()))) {
    issues.push('particle-as-meaning')
  }
  if (exampleEn !== undefined && countWords(exampleEn) > SOFT_MAX_EXAMPLE_WORDS) {
    issues.push('example-over-12-words')
  }
  return issues
}
