import type { DroppedEntry, WorkingEntry } from './types.ts'

function senseKey(entry: WorkingEntry): string {
  return JSON.stringify([entry.word, [...entry.pos].sort()])
}

/**
 * Same cleaned word + same canonical pos in both lists: keep the 3000 entry
 * and drop the 5000 one. Everything else is kept. Dropped entries are
 * returned so they can be reported.
 */
export function mergeLists(entries: readonly WorkingEntry[]): {
  kept: WorkingEntry[]
  dropped: DroppedEntry[]
} {
  const core = new Map<string, WorkingEntry[]>()
  for (const entry of entries) {
    if (entry.list !== '3000') continue
    const key = senseKey(entry)
    core.set(key, [...(core.get(key) ?? []), entry])
  }

  const kept: WorkingEntry[] = []
  const dropped: DroppedEntry[] = []
  for (const entry of entries) {
    const keptInstead = entry.list === '5000' ? core.get(senseKey(entry)) : undefined
    if (keptInstead) dropped.push({ entry, reason: 'cross-list-overlap', keptInstead })
    else kept.push(entry)
  }
  return { kept, dropped }
}
