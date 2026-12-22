/** CEFR levels that appear in the Oxford 3000/5000 lists. */
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const
export type Level = (typeof LEVELS)[number]

/** Where a level sorts: A1 first, an entry with no level after them all. */
export const levelRank = (level: Level | undefined): number =>
  level === undefined ? LEVELS.length : LEVELS.indexOf(level)

/** The two Oxford lists that ship with the app. */
export const LISTS = ['3000', '5000'] as const

/**
 * Which word list an entry belongs to: an Oxford list, or the list of an
 * optional local data pack (see docs/local-packs.md), which brings its own id.
 */
export type ListId = string

/** Canonical parts of speech. Raw CSV values are mapped onto this set. */
export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'preposition',
  'conjunction',
  'determiner',
  'pronoun',
  'exclamation',
  'number',
  'modal-verb',
  'auxiliary-verb',
  'article',
  'infinitive-marker',
  /** A multi-word expression or phrasal verb that the source gives no part of speech. */
  'phrase',
] as const
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number]

/** One vocabulary entry. Thai translations live elsewhere, keyed by `id`. */
export interface VocabEntry {
  /** Stable, deterministic identifier. See scripts/vocab/makeId.ts. */
  id: string
  /** Cleaned display form. */
  word: string
  /** Canonical parts of speech. */
  pos: PartOfSpeech[]
  /** Original part-of-speech text from the CSV, kept for traceability. */
  posRaw: string
  /** The CEFR level. Oxford entries all have one; a data pack's may have none. */
  level?: Level
  list: ListId
  /** Sense note from the CSV, e.g. "money" / "river". */
  note?: string
  /**
   * Which meaning of the word the entry is, as its source writes it, for
   * sources that label senses. Kept apart from `note`.
   */
  sense?: string
  /**
   * Generated forms of a data pack's template headword, when they differ from
   * `word`: what to show, its other variants, and what to read aloud.
   */
  display?: string
  also?: string[]
  speech?: string
  /**
   * The owner's own hint about the word (a data pack's `note` column). Shown in
   * the word panel only, never on a card.
   */
  reviewNote?: string
  /** Data-quality flags, e.g. "duplicate-no-note". */
  flags: string[]
}
