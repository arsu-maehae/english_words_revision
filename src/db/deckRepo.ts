import { newId } from '../lib/id/newId.ts'
import type { CustomDeck } from '../types/deck.ts'
import { db } from './db.ts'

export interface NewDeckInput {
  name: string
  description?: string
  wordIds?: string[]
}

export async function createDeck(input: NewDeckInput): Promise<CustomDeck> {
  const deck: CustomDeck = {
    id: newId(),
    name: input.name,
    description: input.description ?? '',
    wordIds: input.wordIds ?? [],
    createdAt: Date.now(),
  }
  await db.customDecks.add(deck)
  return deck
}

export function getDeck(id: string): Promise<CustomDeck | undefined> {
  return db.customDecks.get(id)
}

/** All custom decks, oldest first. */
export function getAllDecks(): Promise<CustomDeck[]> {
  return db.customDecks.orderBy('createdAt').toArray()
}

/** Change a deck's name, description or words. Returns false if it does not exist. */
export async function updateDeck(
  id: string,
  patch: Partial<Pick<CustomDeck, 'name' | 'description' | 'wordIds'>>,
): Promise<boolean> {
  return (await db.customDecks.update(id, patch)) > 0
}

/** Add words to a deck. Returns how many were not already in it. */
export function addWords(id: string, wordIds: readonly string[]): Promise<number> {
  return db.transaction('rw', db.customDecks, async () => {
    const deck = await db.customDecks.get(id)
    if (deck === undefined) throw new Error(`No deck "${id}"`)
    const words = [...new Set([...deck.wordIds, ...wordIds])]
    await db.customDecks.update(id, { wordIds: words })
    return words.length - new Set(deck.wordIds).size
  })
}

/** Take words out of a deck. Returns how many were in it. Cards are not touched. */
export function removeWords(id: string, wordIds: readonly string[]): Promise<number> {
  return db.transaction('rw', db.customDecks, async () => {
    const deck = await db.customDecks.get(id)
    if (deck === undefined) throw new Error(`No deck "${id}"`)
    const gone = new Set(wordIds)
    const words = deck.wordIds.filter((wordId) => !gone.has(wordId))
    await db.customDecks.update(id, { wordIds: words })
    return deck.wordIds.length - words.length
  })
}

/** Delete the deck only: progress belongs to words, so cards and logs stay. */
export function deleteDeck(id: string): Promise<void> {
  return db.customDecks.delete(id)
}
