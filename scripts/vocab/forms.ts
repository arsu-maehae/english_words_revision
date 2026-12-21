/**
 * The generated forms of a data pack's headword (docs/local-packs.md). The
 * source writes dictionary templates ("put sth off or put off sth",
 * "a big/small, etc. thing"); these rules derive what to show and what to read
 * aloud. The source word is never changed.
 */

export interface Forms {
  /** The form to show: the first variant. */
  display: string
  /** The other variants, shown as "also". */
  also: string[]
  /** What text-to-speech reads: no abbreviations, brackets, slashes or "etc.". */
  speech: string
}

const firstWord = (text: string) => text.split(/\s+/)[0]?.replace(/[()]/g, '').toLowerCase()

/**
 * The variants a template lists: separated by ";", or by " or " when both sides
 * start with the same word ("take off sth or take sth off", but not
 * "now or never").
 */
export function variantsOf(word: string): string[] {
  return word
    .split(/\s*;\s*/)
    .flatMap((part) => {
      const sides = part.split(/\s+or\s+/)
      const [first = part, ...rest] = sides
      return rest.every((side) => firstWord(side) === firstWord(first)) ? sides : [part]
    })
    .filter((variant) => variant !== '')
}

/** One variant as it should be said. */
export function spokenText(variant: string): string {
  return (
    variant
      .replace(/,?\s*\betc\b\./g, '')
      .replace(/[()]/g, '')
      // "sth/doing sth" offers two ways to finish, not two words.
      .replace(/\b(sth|sb)\/doing \1\b/g, '$1')
      // Of the choices around a slash, read the first.
      .replace(/(\/[^\s/,.;?!]+)+/g, '')
      .replace(/\bsb's\b/g, "somebody's")
      .replace(/\bsb\b/g, 'somebody')
      .replace(/\bsth\b/g, 'something')
      .replace(/\s+/g, ' ')
      .trim()
  )
}

export function formsOf(word: string): Forms {
  const [display = word, ...also] = variantsOf(word)
  return { display, also, speech: spokenText(display) }
}
