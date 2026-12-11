import { ResourceLoadError } from '../resource/fetchJson.ts'
import { LEVELS, LISTS, PARTS_OF_SPEECH, type VocabEntry } from '../../types/vocab.ts'

/** The vocabulary file failed validation. */
export class VocabLoadError extends ResourceLoadError {
  override name = 'VocabLoadError'
}

/** All entries plus an id lookup. */
export interface LoadedVocab {
  entries: VocabEntry[]
  byId: Map<string, VocabEntry>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value !== ''

const isOneOf = (options: readonly string[], value: unknown): boolean =>
  typeof value === 'string' && options.includes(value)

/** Why `item` is not a valid VocabEntry, or undefined if it is. */
function problemWith(item: unknown): string | undefined {
  if (!isRecord(item)) return 'is not an object'
  if (!isNonEmptyString(item.id)) return 'has no "id" string'
  if (!isNonEmptyString(item.word)) return 'has no "word" string'
  if (
    !Array.isArray(item.pos) ||
    item.pos.length === 0 ||
    !item.pos.every((pos: unknown) => isOneOf(PARTS_OF_SPEECH, pos))
  ) {
    return '"pos" is not a non-empty list of known parts of speech'
  }
  if (typeof item.posRaw !== 'string') return 'has no "posRaw" string'
  if (!isOneOf(LEVELS, item.level)) return '"level" is not one of A1-C1'
  if (!isOneOf(LISTS, item.list)) return '"list" is not "3000" or "5000"'
  if (item.note !== undefined && typeof item.note !== 'string') return '"note" is not a string'
  if (!Array.isArray(item.flags) || !item.flags.every((f: unknown) => typeof f === 'string')) {
    return '"flags" is not a list of strings'
  }
  return undefined
}

/**
 * Lightweight runtime check of the parsed vocab.json: it is an array with the
 * expected number of entries, every entry has the required fields, and ids are
 * unique. Throws a VocabLoadError describing the first problem.
 */
export function validateVocab(json: unknown, expectedCount: number): LoadedVocab {
  if (!Array.isArray(json)) throw new VocabLoadError('Vocabulary data is not an array')
  if (json.length !== expectedCount) {
    throw new VocabLoadError(
      `Vocabulary has ${String(json.length)} entries but ${String(expectedCount)} were expected`,
    )
  }

  const byId = new Map<string, VocabEntry>()
  for (const [index, item] of (json as unknown[]).entries()) {
    const problem = problemWith(item)
    if (problem !== undefined) {
      throw new VocabLoadError(`Vocabulary entry ${String(index)} ${problem}`)
    }
    const entry = item as VocabEntry
    if (byId.has(entry.id)) throw new VocabLoadError(`Duplicate vocabulary id "${entry.id}"`)
    byId.set(entry.id, entry)
  }
  return { entries: json as VocabEntry[], byId }
}
