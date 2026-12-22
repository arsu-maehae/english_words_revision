import { levelRank, type VocabEntry } from '../../src/types/vocab.ts'
import type { TodoBatch, TodoEntry } from './types.ts'

export const BATCH_SIZE = 100

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Accent-free lowercase, so "résumé" sorts with the Rs. Code-unit comparison, never locale. */
const wordKey = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** List 3000 before 5000, then level A1 -> C1, then word, then id. */
function compareEntries(a: VocabEntry, b: VocabEntry): number {
  return (
    compareText(a.list, b.list) ||
    levelRank(a.level) - levelRank(b.level) ||
    compareText(wordKey(a.word), wordKey(b.word)) ||
    compareText(a.word, b.word) ||
    compareText(a.id, b.id)
  )
}

function toTodoEntry(entry: VocabEntry): TodoEntry {
  return {
    id: entry.id,
    word: entry.word,
    pos: entry.pos,
    posRaw: entry.posRaw,
    ...(entry.level === undefined ? {} : { level: entry.level }),
    list: entry.list,
    ...(entry.note === undefined ? {} : { note: entry.note }),
  }
}

/** Zero-padded batch number: 1 -> "001". */
export const batchName = (index: number): string => String(index).padStart(3, '0')

/**
 * Split the vocabulary into translation batches of `size` entries, in a fixed
 * order. Deterministic: the same vocabulary always gives identical batches.
 */
export function prepareBatches(vocab: readonly VocabEntry[], size = BATCH_SIZE): TodoBatch[] {
  const sorted = [...vocab].sort(compareEntries).map(toTodoEntry)
  const batches: TodoBatch[] = []
  for (let start = 0; start < sorted.length; start += size) {
    batches.push({
      batch: batchName(batches.length + 1),
      entries: sorted.slice(start, start + size),
    })
  }
  return batches
}
