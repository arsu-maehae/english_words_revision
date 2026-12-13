/**
 * Which of two versions of the same record stays. Pure.
 *
 * The rule is one total order, so that any two devices pick the same winner
 * whichever order they meet the versions in (see docs/sync.md):
 *
 * 1. the later `updatedAt`;
 * 2. then a deletion over a live record;
 * 3. then, for cards, the one with more reviews (`reps`);
 * 4. then the content itself, compared as text.
 */
import type { SyncRecord } from '../../types/sync.ts'

const repsOf = (record: SyncRecord) =>
  record.kind === 'card' && typeof record.data.reps === 'number' ? record.data.reps : 0

/** A value as text, the same for equal values however their fields are ordered. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, inner: unknown) =>
    typeof inner === 'object' && inner !== null && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  )
}

/** Positive if `a` wins over `b`, negative if `b` wins, 0 if they are the same. */
export function compareRecords(a: SyncRecord, b: SyncRecord): number {
  const order =
    a.updatedAt - b.updatedAt || Number(a.deleted) - Number(b.deleted) || repsOf(a) - repsOf(b)
  if (order !== 0) return order
  const left = canonical(a.data)
  const right = canonical(b.data)
  return left === right ? 0 : left < right ? -1 : 1
}

export function mergeRecord(a: SyncRecord, b: SyncRecord): SyncRecord {
  return compareRecords(a, b) >= 0 ? a : b
}

/** What a device does with a record it has pulled. */
export type Decision =
  /** Apply it here. */
  | 'take-remote'
  /** Ours wins: upload it again. */
  | 'keep-local'
  /** Nothing to do either way. */
  | 'same'
  /** A reset erased it: delete it here and in the account. */
  | 'erased'

/**
 * `local` is what this device holds under the same key: a row, a deletion, or
 * nothing. `watermark` is the time of the latest reset covering this kind, or 0.
 */
export function decide(
  local: SyncRecord | undefined,
  remote: SyncRecord,
  watermark: number,
): Decision {
  // A watermark of 0 means there has been no reset.
  if (!remote.deleted && watermark > 0 && remote.updatedAt <= watermark) {
    if (local === undefined) return 'erased'
    // A newer row, or a later deletion, is what the account should hold instead.
    return local.updatedAt > watermark ? 'keep-local' : 'erased'
  }
  if (local === undefined) return 'take-remote'
  const order = compareRecords(remote, local)
  if (order === 0) return 'same'
  return order > 0 ? 'take-remote' : 'keep-local'
}
