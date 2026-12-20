import type { Level, ListId, VocabEntry } from '../../types/vocab.ts'
import type { LoadedVocab } from './validateVocab.ts'

/** A valid VocabEntry for tests. `word` and `id` default from a counter. */
let counter = 0
export function makeEntry(overrides: Partial<VocabEntry> = {}): VocabEntry {
  counter += 1
  const word = overrides.word ?? `word${String(counter)}`
  const list = overrides.list ?? '3000'
  return {
    id: `${list}-${word}-n`,
    word,
    pos: ['noun'],
    posRaw: 'n.',
    level: 'A1',
    list,
    flags: [],
    ...overrides,
  }
}

/** `count` entries in one list + level, with ids `${list}-${level}-${i}`. */
export function makeEntries(list: ListId, level: Level, count: number): VocabEntry[] {
  return Array.from({ length: count }, (_, i) =>
    makeEntry({
      word: `${level.toLowerCase()}${String(i)}`,
      id: `${list}-${level}-${String(i)}`,
      list,
      level,
    }),
  )
}

export function makeVocab(entries: VocabEntry[], packs: LoadedVocab['packs'] = []): LoadedVocab {
  return { entries, byId: new Map(entries.map((entry) => [entry.id, entry])), packs }
}
