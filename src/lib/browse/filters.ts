import type { Level, ListId, PartOfSpeech, VocabEntry } from '../../types/vocab.ts'
import type { DisplayEntry } from '../translations/displayEntry.ts'

/** The "translation status" filter values. */
export const STATUSES = ['translated', 'awaiting', 'verified', 'edited', 'ignored'] as const
export type WordStatus = (typeof STATUSES)[number]

/** An absent field means "any". */
export interface BrowseFilters {
  list?: ListId
  level?: Level
  pos?: PartOfSpeech
  status?: WordStatus
  /** A built-in or custom deck id. */
  deck?: string
}

/** What the filters need to know beyond the vocabulary entry itself. */
export interface FilterContext {
  /** What is shown for each word; a word not in the map awaits translation. */
  display: ReadonlyMap<string, DisplayEntry>
  /** Words the user has edited. */
  edited: ReadonlySet<string>
  /** Words the user doesn't want to study. */
  ignored: ReadonlySet<string>
  /** Words of the deck in `filters.deck`; undefined if that deck does not exist. */
  deckWords: ReadonlySet<string> | undefined
}

function hasStatus(wordId: string, status: WordStatus, context: FilterContext): boolean {
  switch (status) {
    case 'translated':
      return context.display.has(wordId)
    case 'awaiting':
      return !context.display.has(wordId)
    case 'verified':
      return context.display.get(wordId)?.verified === true
    case 'edited':
      return context.edited.has(wordId)
    case 'ignored':
      return context.ignored.has(wordId)
  }
}

/** True if the word passes every filter that is set. */
export function matchesFilters(
  entry: VocabEntry,
  filters: BrowseFilters,
  context: FilterContext,
): boolean {
  if (filters.list !== undefined && entry.list !== filters.list) return false
  if (filters.level !== undefined && entry.level !== filters.level) return false
  if (filters.pos !== undefined && !entry.pos.includes(filters.pos)) return false
  if (filters.status !== undefined && !hasStatus(entry.id, filters.status, context)) return false
  // A deck that no longer exists matches nothing, rather than silently everything.
  if (filters.deck !== undefined && context.deckWords?.has(entry.id) !== true) return false
  return true
}
