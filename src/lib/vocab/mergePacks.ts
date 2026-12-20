import type { LocalPack } from '../packs/types.ts'
import type { LoadedVocab } from './validateVocab.ts'

/**
 * Add the entries of local packs to the loaded vocabulary. A pack whose ids
 * clash with a word that is already there is left out whole, so a pack can
 * never replace or hide an Oxford word.
 */
export function mergePacks(base: LoadedVocab, packs: readonly LocalPack[]): LoadedVocab {
  const entries = [...base.entries]
  const byId = new Map(base.byId)
  const used: LoadedVocab['packs'][number][] = []
  for (const pack of packs) {
    if (pack.vocab.some((entry) => byId.has(entry.id))) continue
    for (const entry of pack.vocab) {
      entries.push(entry)
      byId.set(entry.id, entry)
    }
    used.push({ id: pack.id, list: pack.list, listLabel: pack.listLabel, decks: pack.decks })
  }
  return used.length === 0 ? base : { entries, byId, packs: [...base.packs, ...used] }
}
