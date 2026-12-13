import { newId } from '../lib/id/newId.ts'
import type { CustomDeck } from '../types/deck.ts'
import { db } from './db.ts'
import { bury, metaTables, recordWritten, stampFor } from './syncMeta.ts'

export interface NewDeckInput {
  name: string
  description?: string
  wordIds?: string[]
}

const tables = () => [db.customDecks, ...metaTables()]

/** Save a deck, stamped. Call inside a transaction over `tables()`. */
async function writeDeck(deck: CustomDeck, now: number): Promise<CustomDeck> {
  const updatedAt = await stampFor('customDeck', deck.id, deck.updatedAt, now)
  const stamped = { ...deck, updatedAt }
  await db.customDecks.put(stamped)
  await recordWritten('customDeck', [deck.id])
  return stamped
}

export function createDeck(input: NewDeckInput): Promise<CustomDeck> {
  return db.transaction('rw', tables(), async () => {
    const now = Date.now()
    const id = newId()
    const deck: CustomDeck = {
      id,
      name: input.name,
      description: input.description ?? '',
      wordIds: input.wordIds ?? [],
      createdAt: now,
      updatedAt: await stampFor('customDeck', id, undefined, now),
    }
    await db.customDecks.add(deck)
    await recordWritten('customDeck', [id])
    return deck
  })
}

export function getDeck(id: string): Promise<CustomDeck | undefined> {
  return db.customDecks.get(id)
}

/** All custom decks, oldest first. */
export function getAllDecks(): Promise<CustomDeck[]> {
  return db.customDecks.orderBy('createdAt').toArray()
}

/** Change a deck's name, description or words. Returns false if it does not exist. */
export function updateDeck(
  id: string,
  patch: Partial<Pick<CustomDeck, 'name' | 'description' | 'wordIds'>>,
): Promise<boolean> {
  return db.transaction('rw', tables(), async () => {
    const deck = await db.customDecks.get(id)
    if (deck === undefined) return false
    const next = { ...deck, ...patch }
    // Saving what is already there must not count as a newer version.
    if (JSON.stringify(next) !== JSON.stringify(deck)) await writeDeck(next, Date.now())
    return true
  })
}

/** Add words to a deck. Returns how many were not already in it. */
export function addWords(id: string, wordIds: readonly string[]): Promise<number> {
  return db.transaction('rw', tables(), async () => {
    const deck = await db.customDecks.get(id)
    if (deck === undefined) throw new Error(`No deck "${id}"`)
    const words = [...new Set([...deck.wordIds, ...wordIds])]
    const added = words.length - new Set(deck.wordIds).size
    if (added > 0) await writeDeck({ ...deck, wordIds: words }, Date.now())
    return added
  })
}

/** Take words out of a deck. Returns how many were in it. Cards are not touched. */
export function removeWords(id: string, wordIds: readonly string[]): Promise<number> {
  return db.transaction('rw', tables(), async () => {
    const deck = await db.customDecks.get(id)
    if (deck === undefined) throw new Error(`No deck "${id}"`)
    const gone = new Set(wordIds)
    const words = deck.wordIds.filter((wordId) => !gone.has(wordId))
    const removed = deck.wordIds.length - words.length
    if (removed > 0) await writeDeck({ ...deck, wordIds: words }, Date.now())
    return removed
  })
}

/** Delete the deck only: progress belongs to words, so cards and logs stay. */
export function deleteDeck(id: string): Promise<void> {
  return db.transaction('rw', tables(), async () => {
    const deck = await db.customDecks.get(id)
    if (deck === undefined) return
    await db.customDecks.delete(id)
    await bury('customDeck', [{ key: id, previous: deck.updatedAt }], Date.now())
  })
}
