import { LEVELS, type VocabEntry } from '../../types/vocab.ts'

/** One word of the search index, with its headword ready for matching. */
export interface SearchItem {
  entry: VocabEntry
  key: string
}

const normalize = (text: string) => text.trim().normalize('NFC').toLowerCase()

const collator = new Intl.Collator('en')

/**
 * The index searched by Browse, built once per vocabulary: headwords
 * lowercased and sorted alphabetically (then by level and id), so results need
 * no sorting at search time.
 */
export function buildSearchIndex(entries: readonly VocabEntry[]): SearchItem[] {
  return entries
    .map((entry) => ({ entry, key: normalize(entry.word) }))
    .sort(
      (a, b) =>
        collator.compare(a.key, b.key) ||
        LEVELS.indexOf(a.entry.level) - LEVELS.indexOf(b.entry.level) ||
        collator.compare(a.entry.id, b.entry.id),
    )
}

/**
 * Words whose English headword or Thai meaning matches `query`. Headwords that
 * START with the query come first, then headwords or Thai text that merely
 * contain it; each group stays alphabetical. An empty query matches everything.
 * `thaiOf` returns the Thai shown for a word, if it has any.
 */
export function searchWords(
  index: readonly SearchItem[],
  query: string,
  thaiOf: (wordId: string) => string | undefined,
): VocabEntry[] {
  const needle = normalize(query)
  if (needle === '') return index.map((item) => item.entry)
  const startsWith: VocabEntry[] = []
  const contains: VocabEntry[] = []
  for (const { entry, key } of index) {
    if (key.startsWith(needle)) startsWith.push(entry)
    else if (key.includes(needle) || thaiOf(entry.id)?.includes(needle) === true) {
      contains.push(entry)
    }
  }
  return [...startsWith, ...contains]
}
