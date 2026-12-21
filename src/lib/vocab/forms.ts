import type { VocabEntry } from '../../types/vocab.ts'

/**
 * The headword as shown. A data pack's template can list variants, and then
 * this is the first one; `word` stays what the source wrote.
 */
export const shownForm = (entry: Pick<VocabEntry, 'word' | 'display'>): string =>
  entry.display ?? entry.word

/** What text-to-speech reads for the word. */
export const spokenForm = (entry: Pick<VocabEntry, 'word' | 'display' | 'speech'>): string =>
  entry.speech ?? shownForm(entry)
