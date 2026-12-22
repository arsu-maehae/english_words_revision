/**
 * A word list with no CEFR level (a data pack whose deck names no levels): its
 * deck, words, card and word panel work, and nothing shows or invents a level.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import { db, settingsRepo } from '../db/index.ts'
import { toStoredReviewLog } from '../db/mappers.ts'
import { resetDatabase } from '../db/test-utils.ts'
import { I18nProvider } from '../i18n/index.ts'
import { makeLevellessPack } from '../lib/packs/testFixtures.ts'
import { newStoredCard } from '../lib/scheduler/scheduler.ts'
import { useTranslations } from '../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../lib/translations/validateTranslations.ts'
import { mergePacks } from '../lib/vocab/mergePacks.ts'
import { makeEntries, makeVocab } from '../lib/vocab/testFixtures.ts'
import { useVocab } from '../lib/vocab/useVocab.ts'
import { TestRouter } from '../test-router.tsx'
import BrowsePage from './browse/BrowsePage.tsx'
import HomePage from './decks/HomePage.tsx'
import ReviewPage from './review/ReviewPage.tsx'
import StatsPage from './stats/StatsPage.tsx'

vi.mock('../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const OXFORD = makeEntries('3000', 'A1', 2)
const PACK = makeLevellessPack('own', 3)
const [FIRST, SECOND] = PACK.vocab
if (FIRST === undefined || SECOND === undefined) throw new Error('empty pack')

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: mergePacks(makeVocab(OXFORD), [PACK]),
    retry: vi.fn(),
  })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations({
      ...Object.fromEntries(OXFORD.map((entry) => [entry.id, { thai: 'ก', verified: false }])),
      ...PACK.translations,
    }),
    retry: vi.fn(),
  })
})

const inApp = (ui: React.ReactElement, path = '/') =>
  render(
    <I18nProvider>
      <TestRouter initialEntries={[path]}>{ui}</TestRouter>
    </I18nProvider>,
  )
const noLevelAnywhere = (within_: HTMLElement) => {
  expect(within_.querySelector('[aria-label^="Level"]')).toBeNull()
}

describe('Home', () => {
  it('shows the deck by its name, with all of its words, after the Oxford decks', async () => {
    inApp(<HomePage />)
    const titles = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent)
    expect(titles).toHaveLength(7)
    expect(titles.at(-1)).toBe('Deck own')
    const item = screen.getByRole('heading', { name: 'Deck own' }).closest('li')
    expect(item).toHaveTextContent('Total3')
    expect(item).toHaveTextContent('New3')
  })
})

describe('Browse', () => {
  it('names the list in its filter, and its words show no level', async () => {
    const user = userEvent.setup()
    inApp(<BrowsePage />, '/browse')
    await screen.findByRole('searchbox')
    const list = screen.getByRole('combobox', { name: 'Word list' })
    expect(
      within(list)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Any', 'Oxford 3000', 'List own'])
    expect(
      within(screen.getByRole('combobox', { name: 'In deck' }))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toContain('Deck own')

    await user.selectOptions(list, 'List own')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('3 words')
    })
    const row = screen.getByRole('button', { name: new RegExp(`^${FIRST.word}`) })
    noLevelAnywhere(row)
    // An Oxford row still has its level.
    await user.selectOptions(list, 'Oxford 3000')
    await waitFor(() => {
      expect(document.querySelector('[aria-label="Level A1"]')).not.toBeNull()
    })
  })

  it('shows the review note in the word panel, and no level there', async () => {
    const user = userEvent.setup()
    inApp(<BrowsePage />, '/browse?list=own')
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${FIRST.word}`) }))
    const panel = await screen.findByRole('dialog')
    expect(panel).toHaveTextContent('Your note')
    expect(panel).toHaveTextContent('my own hint')
    expect(panel).toHaveTextContent('List own')
    expect(panel).toHaveTextContent(`We saw the ${FIRST.word} yesterday.`)
    noLevelAnywhere(panel)
    expect(within(panel).queryByText('Level')).not.toBeInTheDocument()
  })

  it('shows no "Your note" for a word that has none', async () => {
    const user = userEvent.setup()
    inApp(<BrowsePage />, '/browse?list=own')
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${SECOND.word}`) }))
    expect(await screen.findByRole('dialog')).not.toHaveTextContent('Your note')
  })

  it('shows the level of an Oxford word in the panel, as before', async () => {
    const user = userEvent.setup()
    inApp(<BrowsePage />, '/browse?list=3000')
    await user.click(await screen.findByRole('button', { name: /^a10/ }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('Level')).toBeInTheDocument()
  })
})

describe('Review', () => {
  it('studies the deck: no level badge, the note stays off the card, the example has its mark', async () => {
    const user = userEvent.setup()
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/review/own']}>
          <Routes>
            <Route path="review/:deckId" element={<ReviewPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>,
    )
    await user.click(await screen.findByRole('button', { name: /^Show answer/ }))
    const card = document.querySelector<HTMLElement>('.min-h-72')
    if (card === null) throw new Error('no card')
    expect(card).toHaveTextContent('คำ')
    expect(card).not.toHaveTextContent('my own hint')
    noLevelAnywhere(card)
    expect(card.querySelector('mark')?.textContent).toMatch(/^ownword/)
  })
})

describe('Stats', () => {
  it('lists the deck in the progress by deck', async () => {
    await db.cards.bulkAdd([{ ...newStoredCard(FIRST.id, 'en-th', 0), state: State.Review }])
    const at = new Date()
    const answer = fsrs().next(createEmptyCard(at), at, Rating.Good)
    await db.reviewLogs.add({
      ...toStoredReviewLog(`${FIRST.id}:en-th`, answer.log),
      state: State.Review,
      durationMs: 3000,
    })
    inApp(<StatsPage />, '/stats')
    const decks = await screen.findByRole('region', { name: 'Progress by deck' })
    expect(decks).toHaveTextContent('Deck own')
  })
})
