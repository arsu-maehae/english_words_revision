import * as deckRepo from './deckRepo.ts'
import { resetDatabase } from './test-utils.ts'

beforeEach(resetDatabase)

describe('deckRepo', () => {
  it('creates a deck with a uuid, defaults and a timestamp', async () => {
    const before = Date.now()
    const deck = await deckRepo.createDeck({ name: 'Travel' })
    expect(deck.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(deck).toMatchObject({ name: 'Travel', description: '', wordIds: [] })
    expect(deck.createdAt).toBeGreaterThanOrEqual(before)
    expect(await deckRepo.getDeck(deck.id)).toEqual(deck)
  })

  it('gives each deck a different id', async () => {
    const a = await deckRepo.createDeck({ name: 'A' })
    const b = await deckRepo.createDeck({ name: 'B' })
    expect(a.id).not.toBe(b.id)
  })

  it('lists decks oldest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(2000)
      await deckRepo.createDeck({ name: 'second' })
      vi.setSystemTime(1000)
      await deckRepo.createDeck({ name: 'first' })
    } finally {
      vi.useRealTimers()
    }
    expect((await deckRepo.getAllDecks()).map((d) => d.name)).toEqual(['first', 'second'])
  })

  it('updates name, description and words', async () => {
    const deck = await deckRepo.createDeck({ name: 'Old', wordIds: ['a'] })
    expect(await deckRepo.updateDeck(deck.id, { name: 'New', wordIds: ['a', 'b'] })).toBe(true)
    expect(await deckRepo.getDeck(deck.id)).toEqual({
      ...deck,
      name: 'New',
      wordIds: ['a', 'b'],
      updatedAt: expect.any(Number) as number,
    })
    expect((await deckRepo.getDeck(deck.id))?.updatedAt).toBeGreaterThan(deck.updatedAt ?? 0)
  })

  it('reports false when updating a deck that does not exist', async () => {
    expect(await deckRepo.updateDeck('missing', { name: 'x' })).toBe(false)
  })

  it('deletes a deck, and deleting a missing deck is harmless', async () => {
    const deck = await deckRepo.createDeck({ name: 'Gone' })
    await deckRepo.deleteDeck(deck.id)
    await deckRepo.deleteDeck(deck.id)
    expect(await deckRepo.getDeck(deck.id)).toBeUndefined()
    expect(await deckRepo.getAllDecks()).toEqual([])
  })
})
