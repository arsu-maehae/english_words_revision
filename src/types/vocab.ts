/** CEFR levels that appear in the Oxford 3000/5000 lists. */
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const
export type Level = (typeof LEVELS)[number]

/** Which Oxford list an entry comes from. */
export const LISTS = ['3000', '5000'] as const
export type ListId = (typeof LISTS)[number]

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
  level: Level
  list: ListId
  /** Sense note from the CSV, e.g. "money" / "river". */
  note?: string
  /** Data-quality flags, e.g. "duplicate-no-note". */
  flags: string[]
}
