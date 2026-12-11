/**
 * 32-bit FNV-1a hash of a string. Used only to put new cards in a stable
 * pseudo-random order: the same ids always hash the same, on every device and
 * in every session, so the order is shuffled but never changes.
 */
export function hashString(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Sort key of a word in the new-card order: its hash, ties broken by id. */
export function compareNewCardOrder(wordIdA: string, wordIdB: string): number {
  const a = hashString(wordIdA)
  const b = hashString(wordIdB)
  if (a !== b) return a - b
  return wordIdA < wordIdB ? -1 : wordIdA > wordIdB ? 1 : 0
}
