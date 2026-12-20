import type { BuiltInDeck } from '../../types/deck.ts'
import type { TranslationMap } from '../../types/translation.ts'
import type { VocabEntry } from '../../types/vocab.ts'

/** The version of the file layout below. */
export const PACK_FORMAT = 1

/** What the app needs to know about a pack once it is loaded. */
export interface PackInfo {
  /** Unique among packs; also the folder name. */
  id: string
  /** The `list` of every entry in the pack. */
  list: string
  /** How the list is named in Browse. */
  listLabel: string
  /** Built-in decks of the pack: derived by filter, like the Oxford ones. */
  decks: BuiltInDeck[]
}

/**
 * An optional local data pack: extra vocabulary with its own Thai, built on
 * one machine by `npm run build:vocab` and never committed
 * (docs/local-packs.md). Its file is `src/data/local/<id>/pack.json`.
 */
export interface LocalPack extends PackInfo {
  format: typeof PACK_FORMAT
  vocab: VocabEntry[]
  /** Thai for the pack's entries, by entry id. */
  translations: TranslationMap
}
