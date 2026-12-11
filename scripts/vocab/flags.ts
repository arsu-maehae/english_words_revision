import type { WorkingEntry } from './types.ts'

export const FLAG_DUPLICATE_NO_NOTE = 'duplicate-no-note'
export const FLAG_POSSIBLE_DUPLICATE = 'possible-duplicate'
export const FLAG_UNUSUAL_LEVEL = 'unusual-level'
export const FLAG_OVERRIDDEN = 'overridden'

export function withFlag<T extends WorkingEntry>(entry: T, flag: string): T {
  return entry.flags.includes(flag) ? entry : { ...entry, flags: [...entry.flags, flag] }
}

/** Entries with the same list, word and set of parts of speech. */
function senseKey(entry: WorkingEntry): string {
  return JSON.stringify([entry.list, entry.word, [...entry.pos].sort()])
}

/**
 * Same word + pos within one list, and this row has no sense note. Rows that
 * are distinguished by a note (bank n. money/river) are the normal case and
 * are not flagged.
 */
export function flagDuplicateNoNote(entries: readonly WorkingEntry[]): WorkingEntry[] {
  const counts = new Map<string, number>()
  for (const entry of entries) counts.set(senseKey(entry), (counts.get(senseKey(entry)) ?? 0) + 1)
  return entries.map((entry) =>
    entry.note === undefined && (counts.get(senseKey(entry)) ?? 0) > 1
      ? withFlag(entry, FLAG_DUPLICATE_NO_NOTE)
      : entry,
  )
}

/**
 * A word like "a, an" next to a separate "an" row with the same pos in the
 * same list. Both rows are flagged and kept.
 */
export function flagPossibleDuplicates(entries: readonly WorkingEntry[]): WorkingEntry[] {
  const keyOf = (list: string, word: string, entry: WorkingEntry) =>
    JSON.stringify([list, word, [...entry.pos].sort()])
  const single = new Set(
    entries.filter((entry) => !entry.word.includes(',')).map((e) => keyOf(e.list, e.word, e)),
  )
  const partKeys = new Set<string>()
  for (const entry of entries) {
    if (!entry.word.includes(',')) continue
    for (const part of entry.word.split(',').map((p) => p.trim())) {
      const key = keyOf(entry.list, part, entry)
      if (single.has(key)) partKeys.add(key)
    }
  }
  return entries.map((entry) => {
    if (entry.word.includes(',')) {
      const parts = entry.word.split(',').map((p) => p.trim())
      return parts.some((part) => partKeys.has(keyOf(entry.list, part, entry)))
        ? withFlag(entry, FLAG_POSSIBLE_DUPLICATE)
        : entry
    }
    return partKeys.has(keyOf(entry.list, entry.word, entry))
      ? withFlag(entry, FLAG_POSSIBLE_DUPLICATE)
      : entry
  })
}

/** 5000-list entries below B2, or 3000-list entries at C1, are unexpected. */
export function flagUnusualLevel(entries: readonly WorkingEntry[]): WorkingEntry[] {
  return entries.map((entry) => {
    const unusual =
      (entry.list === '5000' && ['A1', 'A2', 'B1'].includes(entry.level)) ||
      (entry.list === '3000' && entry.level === 'C1')
    return unusual ? withFlag(entry, FLAG_UNUSUAL_LEVEL) : entry
  })
}
