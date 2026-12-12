import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { cardRepo, db, ignoredRepo, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { newStoredCard } from '../../lib/scheduler/scheduler.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import HomePage from '../decks/HomePage.tsx'
import ReviewPage from '../review/ReviewPage.tsx'
import BrowsePage from './BrowsePage.tsx'
import { TestRouter } from '../../test-router.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const word = (w: string) =>
  makeEntry({ id: `3000-${w}`, word: w, level: 'A1', list: '3000', pos: ['noun'] })
const WORDS = [word('ant'), word('bee'), word('cow')]

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: makeVocab(WORDS), retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations(
      Object.fromEntries(WORDS.map((w) => [w.id, { thai: 'คำ', verified: false }])),
    ),
    retry: vi.fn(),
  })
})

function renderAt(path: string) {
  return render(
    <I18nProvider>
      <TestRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="browse" element={<BrowsePage />} />
          <Route path="review/:deckId" element={<ReviewPage />} />
        </Routes>
      </TestRouter>
    </I18nProvider>,
  )
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const ignoredIds = async () => (await ignoredRepo.getAll()).map((row) => row.wordId).sort()
const find = (name: string) => screen.findByRole('button', { name })
const a1Card = async () => {
  const heading = await screen.findByRole('heading', { name: 'Oxford 3000 · A1' })
  const card = heading.closest('li')
  if (!card) throw new Error('no card')
  return card
}

describe('ignoring words in Browse', () => {
  it('ignores and restores a word from its row, leaving its progress alone', async () => {
    await cardRepo.putCard(newStoredCard('3000-ant', 'en-th', 1))
    const user = userEvent.setup()
    renderAt('/browse')
    await user.click(await find('Ignore ant'))
    expect(await screen.findByText('Ignored 1. Progress is kept.')).toBeInTheDocument()
    expect(await ignoredIds()).toEqual(['3000-ant'])
    expect(screen.getByRole('button', { name: /^ant(noun)/ })).toHaveTextContent('Ignored')

    await user.click(await find('Stop ignoring ant'))
    await waitFor(async () => {
      expect(await ignoredIds()).toEqual([])
    })
    expect(await db.cards.count()).toBe(1)
  })

  it('ignores and restores a selection', async () => {
    const user = userEvent.setup()
    renderAt('/browse')
    await user.click(await screen.findByRole('checkbox', { name: 'Select ant' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select bee' }))
    expect(screen.queryByRole('button', { name: 'Stop ignoring' })).not.toBeInTheDocument()
    await user.click(button('Ignore'))
    expect(await screen.findByText('Ignored 2. Progress is kept.')).toBeInTheDocument()
    expect(await ignoredIds()).toEqual(['3000-ant', '3000-bee'])

    await user.click(screen.getByRole('checkbox', { name: 'Select ant' }))
    expect(screen.queryByRole('button', { name: 'Ignore' })).not.toBeInTheDocument()
    await user.click(button('Stop ignoring'))
    expect(await screen.findByText('Stopped ignoring 1.')).toBeInTheDocument()
    expect(await ignoredIds()).toEqual(['3000-bee'])
  })

  it('filters by the ignored status', async () => {
    await ignoredRepo.ignore(['3000-bee'])
    renderAt('/browse?status=ignored')
    const list = await screen.findByRole('list', { name: 'Results' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(list).toHaveTextContent('bee')
  })

  it('ignores from the detail panel', async () => {
    const user = userEvent.setup()
    renderAt('/browse?word=3000-cow')
    const panel = await screen.findByRole('dialog', { name: 'cow' })
    await user.click(within(panel).getByRole('button', { name: 'Ignore' }))
    await user.click(await within(panel).findByRole('button', { name: 'Stop ignoring' }))
    await within(panel).findByRole('button', { name: 'Ignore' })
    expect(await ignoredIds()).toEqual([])
  })
})

describe('ignored words elsewhere', () => {
  it('drops them from Home counts and says how many', async () => {
    await ignoredRepo.ignore(['3000-ant'])
    renderAt('/')
    const card = await a1Card()
    expect(card).toHaveTextContent('Total2')
    expect(card).toHaveTextContent('New2')
    expect(card).toHaveTextContent('1 ignored')
  })

  it('counts them again once restored', async () => {
    await ignoredRepo.ignore(['3000-ant'])
    await ignoredRepo.unignore(['3000-ant'])
    renderAt('/')
    const card = await a1Card()
    expect(card).toHaveTextContent('Total3')
    expect(card).not.toHaveTextContent('ignored')
  })

  it('keeps them out of the review queue', async () => {
    await ignoredRepo.ignore(['3000-ant', '3000-bee'])
    renderAt('/review/oxford-3000-a1')
    expect(await screen.findByRole('button', { name: /^Show answer/ })).toBeInTheDocument()
    expect(document.querySelector('p[lang="en"]')).toHaveTextContent('cow')
    expect(screen.getByText('New').nextElementSibling).toHaveTextContent('1')
  })

  it('says so when every word of the deck is ignored', async () => {
    await ignoredRepo.ignore(WORDS.map((w) => w.id))
    renderAt('/review/oxford-3000-a1')
    expect(await screen.findByText('Every word here is ignored')).toBeInTheDocument()
  })

  it('keeps the first date when a word is ignored twice', async () => {
    expect(await ignoredRepo.ignore(['3000-ant'], 5)).toBe(1)
    expect(await ignoredRepo.ignore(['3000-ant', '3000-bee'], 9)).toBe(1)
    expect((await db.ignoredWords.get('3000-ant'))?.ignoredAt).toBe(5)
  })
})
