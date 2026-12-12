import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import { cardRepo, deckRepo, reviewLogRepo, settingsRepo, wordEditRepo } from '../../db/index.ts'
import { toStoredCard, toStoredReviewLog } from '../../db/mappers.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { makeEntries, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import HomePage from './HomePage.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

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

const translated = (ids: string[]) =>
  createLoadedTranslations(
    Object.fromEntries(ids.map((id) => [id, { thai: 'ก', verified: false }])),
  )

/** Only the three 3000 A1 words are translated, as on a fresh install. */
const A1_ONLY = translated(['3000-A1-0', '3000-A1-1', '3000-A1-2'])

const A1 = 'Oxford 3000 · A1'
const A2 = 'Oxford 3000 · A2'

function renderHome() {
  return render(
    <I18nProvider>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </I18nProvider>,
  )
}

/** The text of a deck's card: its stats, and its "awaiting translation" line if any. */
async function deckCard(name: string) {
  const heading = await screen.findByRole('heading', { name })
  const item = heading.closest('li')
  if (!item) throw new Error(`No list item for ${name}`)
  const stats: Record<string, string> = {}
  for (const term of within(item).getAllByRole('term')) {
    stats[term.textContent] = term.nextElementSibling?.textContent ?? ''
  }
  return { stats, text: item.textContent }
}
const statsFor = async (name: string) => (await deckCard(name)).stats

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: vocab, retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({ status: 'ready', data: A1_ONLY, retry: vi.fn() })
})

describe('HomePage on a fresh install', () => {
  it('shows all 6 built-in decks with their word totals', async () => {
    renderHome()
    const expected = [
      [A1, '3'],
      [A2, '2'],
      ['Oxford 3000 · B1', '1'],
      ['Oxford 3000 · B2', '1'],
      ['Oxford 5000 · B1–B2', '3'],
      ['Oxford 5000 · C1', '2'],
    ]
    for (const [name, total] of expected) {
      expect((await statsFor(name ?? '')).Total).toBe(total)
    }
    const items = within(screen.getByRole('region', { name: 'Decks' })).getAllByRole('listitem')
    expect(items).toHaveLength(6)
  })

  it('a translated deck shows what you will study today: all new, nothing else', async () => {
    renderHome()
    expect(await statsFor(A1)).toEqual({ Total: '3', New: '3', Learning: '0', Review: '0' })
    expect((await deckCard(A1)).text).not.toMatch(/awaiting/)
  })

  it('decks without translations show no new cards and say how many words await translation', async () => {
    renderHome()
    expect(await statsFor(A2)).toEqual({ Total: '2', New: '0', Learning: '0', Review: '0' })
    expect((await deckCard(A2)).text).toContain('2 words awaiting translation')
    expect((await deckCard('Oxford 3000 · B1')).text).toContain('1 word awaiting translation')
    expect((await deckCard('Oxford 5000 · B1–B2')).text).toContain('3 words awaiting translation')
  })

  it('a partly translated deck counts only the translated words as new', async () => {
    vi.mocked(useTranslations).mockReturnValue({
      status: 'ready',
      data: translated(['3000-A1-0', '3000-A2-0']),
      retry: vi.fn(),
    })
    renderHome()
    expect(await statsFor(A1)).toMatchObject({ Total: '3', New: '1' })
    expect((await deckCard(A1)).text).toContain('2 words awaiting translation')
    expect(await statsFor(A2)).toMatchObject({ Total: '2', New: '1' })
  })

  it('has a Study link to /review/:deckId for each deck with translated words', async () => {
    const ids = [...vocab.byId.keys()]
    vi.mocked(useTranslations).mockReturnValue({
      status: 'ready',
      data: translated(ids),
      retry: vi.fn(),
    })
    renderHome()
    const link = await screen.findByRole('link', { name: 'Study Oxford 5000 · C1' })
    expect(link).toHaveAttribute('href', '/review/oxford-5000-c1')
    expect(screen.getAllByRole('link', { name: /^Study / })).toHaveLength(6)
  })
})

describe('HomePage decks with nothing translated', () => {
  const inProgress = (deck: string) => `Translations in progress: ${deck}`

  it('says translations are in progress instead of offering Study', async () => {
    const user = userEvent.setup()
    renderHome()
    const card = await deckCard(A2)
    expect(card.stats.Total).toBe('2')
    expect(card.text).toContain('2 words awaiting translation')
    const label = screen.getByRole('button', { name: inProgress(A2) })
    expect(label).toHaveTextContent('Translations in progress')
    expect(label).toHaveAttribute('aria-disabled', 'true')
    expect(label).toHaveAccessibleDescription(/No word in this deck has a Thai translation yet/)
    expect(screen.queryByRole('link', { name: `Study ${A2}` })).not.toBeInTheDocument()
    // Still reachable from the keyboard, and pressing it does nothing.
    label.focus()
    expect(label).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(label).toBeInTheDocument()
  })

  it('keeps Study for a deck that is only partly translated', async () => {
    vi.mocked(useTranslations).mockReturnValue({
      status: 'ready',
      data: translated(['3000-A2-0']),
      retry: vi.fn(),
    })
    renderHome()
    expect(await screen.findByRole('link', { name: `Study ${A2}` })).toHaveAttribute(
      'href',
      '/review/oxford-3000-a2',
    )
    expect((await deckCard(A2)).text).toContain('1 word awaiting translation')
    expect(screen.queryByRole('button', { name: inProgress(A2) })).not.toBeInTheDocument()
  })

  it('keeps Study for an empty deck of your own: translations are not what is missing', async () => {
    await deckRepo.createDeck({ name: 'Mine', description: '' })
    renderHome()
    expect(await screen.findByRole('link', { name: 'Study Mine' })).toBeInTheDocument()
  })

  it('is in Thai too', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    renderHome()
    const label = await screen.findByRole('button', { name: `กำลังแปลคำศัพท์ สำรับ ${A2}` })
    expect(label).toHaveTextContent('กำลังแปลคำศัพท์')
    expect(label).toHaveAccessibleDescription('คำในสำรับนี้ยังไม่มีคำแปลภาษาไทย จึงยังเรียนไม่ได้')
  })
})

describe('HomePage counts follow the study queue', () => {
  const reviewedLongAgo = () => {
    const at = new Date('2026-01-01T00:00:00Z')
    return fsrs().next(createEmptyCard(at), at, Rating.Good).card
  }

  it('a card that is due is a review (or learning) card, not a new one', async () => {
    await cardRepo.putCard(toStoredCard('3000-A1-0', 'en-th', reviewedLongAgo()))
    renderHome()
    const stats = await statsFor(A1)
    expect(stats.New).toBe('2')
    expect(Number(stats.Learning) + Number(stats.Review)).toBe(1)
  })

  it('respects the daily new-card limit', async () => {
    await settingsRepo.update({ newCardsPerDay: 2 })
    renderHome()
    expect(await statsFor(A1)).toMatchObject({ Total: '3', New: '2' })
  })

  it('subtracts new cards already introduced today', async () => {
    await settingsRepo.update({ newCardsPerDay: 2 })
    const first = fsrs().next(createEmptyCard(new Date()), new Date(), Rating.Good)
    await reviewLogRepo.add(toStoredReviewLog('3000-A1-0:en-th', first.log))
    await cardRepo.putCard(toStoredCard('3000-A1-0', 'en-th', first.card))
    renderHome()
    // 3 words, one already studied today (now learning, not due yet), limit 2 minus 1 used.
    expect(await statsFor(A1)).toMatchObject({ New: '1' })
  })

  it('shows 0 new cards when newCardsPerDay is 0', async () => {
    await settingsRepo.update({ newCardsPerDay: 0 })
    renderHome()
    expect(await statsFor(A1)).toMatchObject({ Total: '3', New: '0' })
  })

  it('with both directions on, introduces one direction per word per day', async () => {
    await settingsRepo.update({ directions: ['en-th', 'th-en'] })
    renderHome()
    expect(await statsFor(A1)).toMatchObject({ Total: '3', New: '3' })
  })

  it('a word edit with Thai makes an untranslated word studyable', async () => {
    await wordEditRepo.put({ wordId: '3000-A2-0', thai: 'แก้ไข', updatedAt: 1 })
    renderHome()
    expect(await statsFor(A2)).toMatchObject({ New: '1' })
    expect((await deckCard(A2)).text).toContain('1 word awaiting translation')
  })
})

describe('HomePage "Today" summary', () => {
  async function today() {
    const section = await screen.findByRole('region', { name: 'Today' })
    const figures: Record<string, string> = {}
    for (const term of within(section).getAllByRole('term')) {
      figures[term.textContent] = term.nextElementSibling?.textContent ?? ''
    }
    return { section, figures }
  }

  it('on a fresh install shows the whole budget and nothing studied', async () => {
    renderHome()
    expect((await today()).figures).toEqual({
      'New cards left': '20',
      'Reviews due': '0',
      'Studied today': '0',
    })
  })

  it('says that the limits are shared by all decks', async () => {
    renderHome()
    expect((await today()).section).toHaveTextContent('shared by all decks')
  })

  it('new left drops and studied rises as cards are introduced today', async () => {
    await settingsRepo.update({ newCardsPerDay: 3 })
    const now = new Date()
    for (const id of ['3000-A1-0', '3000-A1-1']) {
      const step = fsrs().next(createEmptyCard(now), now, Rating.Good)
      await reviewLogRepo.add(toStoredReviewLog(`${id}:en-th`, step.log))
      await cardRepo.putCard(toStoredCard(id, 'en-th', step.card))
    }
    renderHome()
    expect((await today()).figures).toEqual({
      'New cards left': '1',
      'Reviews due': '0',
      'Studied today': '2',
    })
  })

  it('counts review cards due today across decks', async () => {
    const at = new Date('2026-01-01T00:00:00Z')
    const card = fsrs().next(createEmptyCard(at), at, Rating.Easy).card // Review, long overdue
    await cardRepo.putCard(toStoredCard('3000-A1-0', 'en-th', card))
    renderHome()
    expect((await today()).figures['Reviews due']).toBe('1')
  })

  it('is in Thai too', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    renderHome()
    expect(await screen.findByRole('region', { name: 'วันนี้' })).toBeInTheDocument()
  })
})

describe('HomePage custom decks', () => {
  it('lists custom decks under "My decks"', async () => {
    const deck = await deckRepo.createDeck({
      name: 'My travel words',
      wordIds: ['3000-A1-0', '3000-A1-1', 'not-in-vocab'],
    })
    renderHome()
    const section = await screen.findByRole('region', { name: 'My decks' })
    expect(within(section).getByRole('heading', { name: 'My travel words' })).toBeInTheDocument()
    expect(await statsFor('My travel words')).toEqual({
      Total: '2',
      New: '2',
      Learning: '0',
      Review: '0',
    })
    expect(screen.getByRole('link', { name: 'Study My travel words' })).toHaveAttribute(
      'href',
      `/review/${deck.id}`,
    )
  })

  it('offers a new deck when there are none', async () => {
    renderHome()
    await statsFor(A1)
    const region = screen.getByRole('region', { name: 'My decks' })
    expect(region).toHaveTextContent('No decks of your own yet.')
    expect(screen.getByRole('button', { name: 'New deck' })).toBeInTheDocument()
  })
})

describe('HomePage in Thai', () => {
  it('shows Thai labels and a Thai awaiting-translation line', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    renderHome()
    expect(await screen.findByRole('heading', { name: 'สำรับคำ' })).toBeInTheDocument()
    const stats = await statsFor(A1)
    expect(Object.keys(stats)).toEqual(['ทั้งหมด', 'คำใหม่', 'กำลังเรียน', 'ทบทวน'])
    expect((await deckCard(A2)).text).toContain('รอแปลอีก 2 คำ')
    // Only the A1 deck has translations to study.
    expect(screen.getAllByRole('link', { name: /^เริ่มเรียน / })).toHaveLength(1)
  })
})

describe('HomePage loading and error states', () => {
  it('shows a loading state while the vocabulary loads', () => {
    vi.mocked(useVocab).mockReturnValue({ status: 'loading', retry: vi.fn() })
    renderHome()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('heading', { name: A1 })).not.toBeInTheDocument()
  })

  it('shows a loading state while the translations load', () => {
    vi.mocked(useTranslations).mockReturnValue({ status: 'loading', retry: vi.fn() })
    renderHome()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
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

  it('shows the error and a retry button when the translations fail to load', async () => {
    const retry = vi.fn()
    vi.mocked(useTranslations).mockReturnValue({
      status: 'error',
      error: new Error('Translation "x" has no "thai" string'),
      retry,
    })
    renderHome()
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the translations')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})
