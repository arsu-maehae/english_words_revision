import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { cardRepo, deckRepo, settingsRepo } from '../../db/index.ts'
import { toStoredCard } from '../../db/mappers.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { makeEntries, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import HomePage from './HomePage.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))

// A small vocabulary: 3000 A1 x3, A2 x2, B1 x1, B2 x1; 5000 B1 x1, B2 x2, C1 x2.
const vocab = makeVocab([
  ...makeEntries('3000', 'A1', 3),
  ...makeEntries('3000', 'A2', 2),
  ...makeEntries('3000', 'B1', 1),
  ...makeEntries('3000', 'B2', 1),
  ...makeEntries('5000', 'B1', 1),
  ...makeEntries('5000', 'B2', 2),
  ...makeEntries('5000', 'C1', 2),
])

const EXPECTED_TOTALS: [string, number][] = [
  ['Oxford 3000 · A1', 3],
  ['Oxford 3000 · A2', 2],
  ['Oxford 3000 · B1', 1],
  ['Oxford 3000 · B2', 1],
  ['Oxford 5000 · B1–B2', 3],
  ['Oxford 5000 · C1', 2],
]

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

/** Read Total / New / Due from a deck's card. */
async function statsFor(name: string): Promise<Record<string, string>> {
  const heading = await screen.findByRole('heading', { name })
  const item = heading.closest('li')
  if (!item) throw new Error(`No list item for ${name}`)
  const stats: Record<string, string> = {}
  for (const term of within(item).getAllByRole('term')) {
    stats[term.textContent] = term.nextElementSibling?.textContent ?? ''
  }
  return stats
}

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: vocab, retry: vi.fn() })
})

describe('HomePage', () => {
  it('shows all 6 built-in decks with their word totals', async () => {
    renderHome()
    for (const [name, total] of EXPECTED_TOTALS) {
      expect((await statsFor(name)).Total).toBe(String(total))
    }
    const items = within(screen.getByRole('region', { name: 'Decks' })).getAllByRole('listitem')
    expect(items).toHaveLength(6)
    expect(EXPECTED_TOTALS.reduce((sum, [, total]) => sum + total, 0)).toBe(vocab.entries.length)
  })

  it('with no study history, every word is new and nothing is due', async () => {
    renderHome()
    for (const [name, total] of EXPECTED_TOTALS) {
      expect(await statsFor(name)).toEqual({ Total: String(total), New: String(total), Due: '0' })
    }
  })

  it('has a Study link to /review/:deckId for each deck', async () => {
    renderHome()
    const link = await screen.findByRole('link', { name: 'Study Oxford 5000 · C1' })
    expect(link).toHaveAttribute('href', '/review/oxford-5000-c1')
    expect(screen.getAllByRole('link', { name: /^Study / })).toHaveLength(6)
  })

  it('reflects study progress: a due card is no longer new', async () => {
    const reviewedAt = new Date('2026-01-01T00:00:00Z')
    const card = fsrs().next(createEmptyCard(reviewedAt), reviewedAt, Rating.Good).card
    await cardRepo.putCard(toStoredCard('3000-A1-0', 'en-th', card)) // due long ago
    renderHome()
    expect(await statsFor('Oxford 3000 · A1')).toEqual({ Total: '3', New: '2', Due: '1' })
    expect(await statsFor('Oxford 3000 · A2')).toEqual({ Total: '2', New: '2', Due: '0' })
  })

  it('counts cards in every enabled direction', async () => {
    await settingsRepo.update({ directions: ['en-th', 'th-en'] })
    renderHome()
    expect(await statsFor('Oxford 3000 · A1')).toEqual({ Total: '6', New: '6', Due: '0' })
  })

  it('lists custom decks under "Your decks"', async () => {
    const deck = await deckRepo.createDeck({
      name: 'My travel words',
      wordIds: ['3000-A1-0', '3000-A1-1', 'not-in-vocab'],
    })
    renderHome()
    const section = await screen.findByRole('region', { name: 'Your decks' })
    expect(within(section).getByRole('heading', { name: 'My travel words' })).toBeInTheDocument()
    expect(await statsFor('My travel words')).toEqual({ Total: '2', New: '2', Due: '0' })
    expect(screen.getByRole('link', { name: 'Study My travel words' })).toHaveAttribute(
      'href',
      `/review/${deck.id}`,
    )
  })

  it('does not show "Your decks" when there are none', async () => {
    renderHome()
    await statsFor('Oxford 3000 · A1')
    expect(screen.queryByRole('region', { name: 'Your decks' })).not.toBeInTheDocument()
  })
})

describe('HomePage loading and error states', () => {
  it('shows a loading state while the vocabulary loads', () => {
    vi.mocked(useVocab).mockReturnValue({ status: 'loading', retry: vi.fn() })
    renderHome()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('heading', { name: 'Oxford 3000 · A1' })).not.toBeInTheDocument()
  })

  it('shows the error and a retry button when the vocabulary fails to load', async () => {
    const retry = vi.fn()
    vi.mocked(useVocab).mockReturnValue({
      status: 'error',
      error: new Error('Vocabulary has 3 entries but 5921 were expected'),
      retry,
    })
    renderHome()
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the word list')
    expect(screen.getByRole('alert')).toHaveTextContent('3 entries but 5921')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})
