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
