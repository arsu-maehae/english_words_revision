import Dexie from 'dexie'
import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../types/card.ts'
import { cardKey } from './mappers.ts'
import { db } from './db.ts'
import { metaTables, recordWritten, stampFor } from './syncMeta.ts'

export function getCard(wordId: string, direction: Direction): Promise<StoredCard | undefined> {
  return db.cards.get(cardKey(wordId, direction))
}

/** Cards for the given words, in one direction or (if omitted) both. */
export async function getCardsByWordIds(
  wordIds: readonly string[],
  direction?: Direction,
): Promise<StoredCard[]> {
  const cards = await db.cards.where('wordId').anyOf(wordIds).toArray()
  return direction === undefined ? cards : cards.filter((card) => card.direction === direction)
}

/** Every stored card (used for deck counts). */
export function getAllCards(): Promise<StoredCard[]> {
  return db.cards.toArray()
}

/**
 * Cards in `direction` that are due at `now` (epoch ms), oldest first.
 * Cards still in State.New are not "due": they are new.
 */
export function getDueCards(
  direction: Direction,
  now: number,
  limit: number,
): Promise<StoredCard[]> {
  return db.cards
    .where('[direction+due]')
    .between([direction, Dexie.minKey], [direction, now], true, true)
    .filter((card) => card.state !== State.New)
    .limit(limit)
    .toArray()
}

/** Insert or replace a card, stamped. Call inside a transaction: see syncMeta. */
export async function writeCard(card: StoredCard, now: number): Promise<void> {
  const previous = await db.cards.get(card.id)
  const updatedAt = await stampFor('card', card.id, previous?.updatedAt, now)
  await db.cards.put({ ...card, updatedAt })
  await recordWritten('card', [card.id])
}

/** Insert or replace a card. */
export function putCard(card: StoredCard): Promise<void> {
  return db.transaction('rw', [db.cards, ...metaTables()], async () => {
    await writeCard(card, Date.now())
  })
}
