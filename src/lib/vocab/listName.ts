import type { PackInfo } from '../packs/types.ts'
import type { ListId } from '../../types/vocab.ts'

/** How a word list is called on screen. Proper names, so not translated. */
export function listName(list: ListId, packs: readonly PackInfo[] = []): string {
  const pack = packs.find((candidate) => candidate.list === list)
  if (pack) return pack.listLabel
  return /^\d+$/.test(list) ? `Oxford ${list}` : list
}

/** The lists to offer in Browse: the Oxford ones, then each pack's. */
export function listChoices(
  vocab: { entries: readonly { list: ListId }[]; packs: readonly PackInfo[] },
  oxford: readonly ListId[],
): { value: ListId; label: string }[] {
  const present = new Set(vocab.entries.map((entry) => entry.list))
  const lists = [...oxford, ...vocab.packs.map((pack) => pack.list)].filter((list) =>
    present.has(list),
  )
  return lists.map((value) => ({ value, label: listName(value, vocab.packs) }))
}

/** What tells entries of one word apart: the note and the sense, if any. */
export function meaningHints(entry: { note?: string; sense?: string }): string[] {
  return [entry.note, entry.sense].filter((hint): hint is string => hint !== undefined)
}
