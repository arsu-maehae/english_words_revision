import type { Deck } from '../../types/deck.ts'

export const MAX_DECK_NAME = 40

export type DeckNameError = 'required' | 'tooLong' | 'duplicate'

const comparable = (name: string) => name.trim().normalize('NFC').toLowerCase()

/**
 * Why `name` can't be a deck's name, or undefined if it can. Names are unique
 * ignoring case and surrounding spaces. `exceptId` is the deck being renamed,
 * which may keep its own name.
 */
export function deckNameError(
  name: string,
  decks: readonly Pick<Deck, 'id' | 'name'>[],
  exceptId?: string,
): DeckNameError | undefined {
  const wanted = comparable(name)
  if (wanted === '') return 'required'
  // Counted in code points, not UTF-16 units.
  if (Array.from(name.trim()).length > MAX_DECK_NAME) return 'tooLong'
  if (decks.some((deck) => deck.id !== exceptId && comparable(deck.name) === wanted)) {
    return 'duplicate'
  }
  return undefined
}
