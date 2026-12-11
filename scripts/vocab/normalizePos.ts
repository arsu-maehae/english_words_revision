import type { PartOfSpeech } from '../../src/types/vocab.ts'
import { DataError } from './errors.ts'

/** Raw CSV token -> canonical part of speech. Exact matches only: never guess. */
const POS_MAP: Readonly<Record<string, PartOfSpeech>> = {
  'n.': 'noun',
  'v.': 'verb',
  'adj.': 'adjective',
  'adv.': 'adverb',
  'prep.': 'preposition',
  'conj.': 'conjunction',
  'det.': 'determiner',
  'pron.': 'pronoun',
  'exclam.': 'exclamation',
  number: 'number',
  'modal v.': 'modal-verb',
  'auxiliary v.': 'auxiliary-verb',
  'indefinite article': 'article',
  'definite article': 'article',
  'infinitive marker': 'infinitive-marker',
}

/**
 * Map a raw pos value such as "det./pron." to canonical parts of speech.
 * Throws a DataError on any token it does not know.
 */
export function normalizePos(raw: string): PartOfSpeech[] {
  const result: PartOfSpeech[] = []
  for (const token of raw.split('/').map((part) => part.trim())) {
    const mapped = Object.hasOwn(POS_MAP, token) ? POS_MAP[token] : undefined
    if (mapped === undefined) {
      throw new DataError(`Unknown part of speech "${token}" in "${raw}"`)
    }
    if (!result.includes(mapped)) result.push(mapped)
  }
  return result
}
