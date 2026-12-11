import { DataError } from './errors.ts'
import { FLAG_DUPLICATE_NO_NOTE, withFlag } from './flags.ts'
import type { IdentifiedEntry, WorkingEntry } from './types.ts'

/** Lowercase ASCII slug. Accents are dropped ("résumé" -> "resume"). */
export function slug(value: string): string {
  const result = value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (result === '') throw new DataError(`Cannot build an id slug from "${value}"`)
  return result
}

/** `${list}-${slug(word)}-${slug(posRaw)}` plus `-${slug(note)}` when there is a note. */
export function makeId(entry: Pick<WorkingEntry, 'list' | 'word' | 'posRaw' | 'note'>): string {
  const base = `${entry.list}-${slug(entry.word)}-${slug(entry.posRaw)}`
  return entry.note === undefined ? base : `${base}-${slug(entry.note)}`
}

/**
 * Give every entry an id. Entries that still collide get -2, -3, ... in input
 * order (the first keeps the plain id) and every entry in a collision is
 * flagged "duplicate-no-note".
 */
export function assignIds(entries: readonly WorkingEntry[]): IdentifiedEntry[] {
  const bases = entries.map(makeId)
  const totals = new Map<string, number>()
  for (const base of bases) totals.set(base, (totals.get(base) ?? 0) + 1)

  const seen = new Map<string, number>()
  const result = entries.map((entry, index): IdentifiedEntry => {
    const base = bases[index] ?? ''
    const occurrence = (seen.get(base) ?? 0) + 1
    seen.set(base, occurrence)
    const id = occurrence === 1 ? base : `${base}-${String(occurrence)}`
    const collides = (totals.get(base) ?? 0) > 1
    return { ...(collides ? withFlag(entry, FLAG_DUPLICATE_NO_NOTE) : entry), id }
  })

  const ids = new Set(result.map((entry) => entry.id))
  if (ids.size !== result.length) throw new DataError('Generated ids are not unique')
  return result
}
