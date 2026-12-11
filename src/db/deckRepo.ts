import type { CustomDeck } from '../types/deck.ts'
import { db } from './db.ts'

export interface NewDeckInput {
  name: string
  description?: string
  wordIds?: string[]
}

export async function createDeck(input: NewDeckInput): Promise<CustomDeck> {
  const deck: CustomDeck = {
    id: crypto.randomUUID(),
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

export function deleteDeck(id: string): Promise<void> {
  return db.customDecks.delete(id)
}
