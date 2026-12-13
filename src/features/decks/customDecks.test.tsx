import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { clearWriteError } from '../../components/writeError.ts'
import WriteErrorBanner from '../../components/WriteErrorBanner.tsx'
import { cardRepo, db, deckRepo, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { newStoredCard } from '../../lib/scheduler/scheduler.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import BrowsePage from '../browse/BrowsePage.tsx'
import ReviewPage from '../review/ReviewPage.tsx'
import HomePage from './HomePage.tsx'
import { TestRouter } from '../../test-router.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

// 60 words, so that "all matches" is more than one page of 50.
const WORDS = Array.from({ length: 60 }, (_, i) => {
  const word = `word${String(i).padStart(2, '0')}`
  return makeEntry({ id: `3000-${word}`, word, level: 'A1', list: '3000', pos: ['noun'] })
})
const TRANSLATIONS = Object.fromEntries(WORDS.map((w) => [w.id, { thai: 'คำ', verified: false }]))
const id = (n: number) => `3000-word${String(n).padStart(2, '0')}`

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: makeVocab(WORDS), retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations(TRANSLATIONS),
    retry: vi.fn(),
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  clearWriteError()
})

function renderAt(path: string) {
  return render(
    <I18nProvider>
      <TestRouter initialEntries={[path]}>
        <WriteErrorBanner />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="browse" element={<BrowsePage />} />
          <Route path="review/:deckId" element={<ReviewPage />} />
        </Routes>
      </TestRouter>
    </I18nProvider>,
  )
}

type User = ReturnType<typeof userEvent.setup>
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const check = (name: string) => screen.getByRole('checkbox', { name })
const nameField = () => screen.getByRole('textbox', { name: 'Deck name' })
const decks = () => deckRepo.getAllDecks()
const deckCard = async (name: string) => {
  const heading = await screen.findByRole('heading', { name })
  const card = heading.closest('li')
  if (!card) throw new Error(`no card for ${name}`)
  return card
}
const openBrowse = async (search = '') => {
  const view = renderAt(`/browse${search}`)
  await screen.findByRole('checkbox', { name: 'Select this page' })
  return view
}

async function createDeck(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: 'New deck' }))
  if (name !== '') await user.type(nameField(), name)
  await user.click(button('Create'))
}

describe('decks on Home', () => {
  it('moves focus to the first deck when the welcome card is dismissed', async () => {
    const user = userEvent.setup()
    renderAt('/')
    const gotIt = await screen.findByRole('button', { name: 'Got it' })
    gotIt.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Welcome' })).not.toBeInTheDocument()
    })
    expect(screen.getAllByRole('link', { name: /^Study / })[0]).toHaveFocus()
  })

  it('has the welcome card in place as soon as the decks show, so nothing jumps', async () => {
    renderAt('/')
    await screen.findByRole('heading', { name: 'Decks' })
    // No waiting here: a card that arrived later would push the decks down.
    expect(screen.getByRole('region', { name: 'Welcome' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
  })

  it('creates a deck with a name and an optional description', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.click(await screen.findByRole('button', { name: 'New deck' }))
    expect(nameField()).toHaveFocus()
    await user.type(nameField(), '  Travel  ')
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'For the trip')
    await user.click(button('Create'))

    const card = await deckCard('Travel')
    expect(card).toHaveTextContent('For the trip')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await decks()).toMatchObject([
      { name: 'Travel', description: 'For the trip', wordIds: [] },
    ])
  })

  it('lists "My decks" first once there is one, and last until then', async () => {
    const headings = () =>
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    const user = userEvent.setup()
    await settingsRepo.update({ welcomeDismissedAt: 1 }) // only the deck lists matter here
    renderAt('/')
    await screen.findByRole('button', { name: 'New deck' })
    expect(headings()).toEqual(['Today', 'Decks', 'My decks'])

    await createDeck(user, 'Travel')
    await deckCard('Travel')
    expect(headings()).toEqual(['Today', 'My decks', 'Decks'])
  })

  it('requires a name, at most 40 characters, not already taken', async () => {
    await deckRepo.createDeck({ name: 'Travel' })
    const user = userEvent.setup()
    renderAt('/')
    await createDeck(user, '')
    expect(nameField()).toHaveAccessibleDescription('Give the deck a name.')
    await user.type(nameField(), 'tRAVEL')
    await user.click(button('Create'))
    expect(nameField()).toHaveAccessibleDescription('You already have a deck with this name.')
    await user.click(button('Create'))
    await user.clear(nameField())
    await user.type(nameField(), 'x'.repeat(41))
    await user.click(button('Create'))
    expect(nameField()).toHaveAccessibleDescription('Keep the name to 40 characters or fewer.')
    await user.click(button('Create'))
    expect(await decks()).toHaveLength(1)
  })

  it('renames a deck', async () => {
    await deckRepo.createDeck({ name: 'Travel', wordIds: [id(1)] })
    const user = userEvent.setup()
    renderAt('/')
    await user.click(await screen.findByRole('button', { name: 'Rename Travel' }))
    await user.clear(nameField())
    await user.type(nameField(), 'Trips')
    await user.click(button('Save'))
    await deckCard('Trips')
    expect(await decks()).toMatchObject([{ name: 'Trips', wordIds: [id(1)] }])
  })

  it('deletes a deck after confirming, and keeps the progress on its words', async () => {
    await deckRepo.createDeck({ name: 'Travel', wordIds: [id(1)] })
    await cardRepo.putCard(newStoredCard(id(1), 'en-th', Date.now()))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/')
    await user.click(await screen.findByRole('button', { name: 'Delete Travel' }))
    expect(confirm.mock.calls[0]?.[0]).toContain('progress on its words is kept')
    expect(await decks()).toHaveLength(1)

    await user.click(button('Delete Travel'))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Travel' })).not.toBeInTheDocument()
    })
    expect(await decks()).toEqual([])
    expect(await db.cards.count()).toBe(1)
  })
})

describe('adding and removing words in Browse', () => {
  const addTo = async (user: User) => {
    await user.click(button('Add to deck…'))
    return screen.getByRole('dialog')
  }

  it('adds the ticked words to a new deck', async () => {
    const user = userEvent.setup()
    await openBrowse()
    await user.click(check('Select word01'))
    await user.click(check('Select word03'))
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    await addTo(user)
    await user.type(nameField(), 'Travel')
    await user.click(button('Add'))

    expect(await screen.findByText('Added 2 to “Travel”.')).toBeInTheDocument()
    expect((await decks())[0]?.wordIds).toEqual([id(1), id(3)])
    expect(check('Select word01')).not.toBeChecked()
  })

  it('selects this page or every match, across pages', async () => {
    const user = userEvent.setup()
    await openBrowse()
    await user.click(check('Select this page'))
    expect(screen.getByText('50 selected')).toBeInTheDocument()
    await user.click(button('Next'))
    expect(check('Select word50')).not.toBeChecked()
    expect(screen.getByText('50 selected')).toBeInTheDocument()
    await user.click(button('Select all 60 matches'))
    expect(screen.getByText('60 selected')).toBeInTheDocument()
    expect(check('Select this page')).toBeChecked()
    await user.click(button('Clear selection'))
    expect(screen.queryByText(/selected$/)).not.toBeInTheDocument()
  })

  it('drops the selection when the search changes', async () => {
    const user = userEvent.setup()
    await openBrowse()
    await user.click(check('Select word01'))
    await user.type(screen.getByRole('searchbox'), 'word2')
    await waitFor(() => {
      expect(screen.queryByText('1 selected')).not.toBeInTheDocument()
    })
  })

  it('adds to an existing deck without repeating words', async () => {
    const deck = await deckRepo.createDeck({ name: 'Travel', wordIds: [id(1)] })
    const user = userEvent.setup()
    await openBrowse()
    await user.click(check('Select word01'))
    await user.click(check('Select word02'))
    const dialog = await addTo(user)
    expect(within(dialog).getByRole('radio', { name: 'Travel' })).toBeChecked()
    await user.click(button('Add'))
    expect(await screen.findByText('Added 1 to “Travel”.')).toBeInTheDocument()
    expect((await deckRepo.getDeck(deck.id))?.wordIds).toEqual([id(1), id(2)])
  })

  it('will not make a second deck with the same name', async () => {
    await deckRepo.createDeck({ name: 'Travel' })
    const user = userEvent.setup()
    await openBrowse()
    await user.click(check('Select word01'))
    await addTo(user)
    await user.click(screen.getByRole('radio', { name: 'New deck' }))
    await user.type(nameField(), 'travel')
    await user.click(button('Add'))
    expect(nameField()).toHaveAccessibleDescription('You already have a deck with this name.')
    expect(await decks()).toHaveLength(1)
  })

  it('offers "Remove from deck" only when filtered to your own deck', async () => {
    const deck = await deckRepo.createDeck({ name: 'Travel', wordIds: [id(1), id(2)] })
    await cardRepo.putCard(newStoredCard(id(1), 'en-th', Date.now()))
    const user = userEvent.setup()
    const builtIn = await openBrowse('?deck=oxford-3000-a1')
    await user.click(check('Select word01'))
    expect(screen.queryByRole('button', { name: 'Remove from deck' })).not.toBeInTheDocument()
    builtIn.unmount()

    await openBrowse(`?deck=${deck.id}`)
    await user.click(check('Select word01'))
    await user.click(button('Remove from deck'))
    expect(
      await screen.findByText('Removed 1 from “Travel”. Study progress is kept.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Select word01' })).not.toBeInTheDocument()
    expect((await deckRepo.getDeck(deck.id))?.wordIds).toEqual([id(2)])
    expect(await db.cards.count()).toBe(1)
  })
})

describe('studying a custom deck', () => {
  it('shows the same counts on Home as other decks', async () => {
    await deckRepo.createDeck({ name: 'Travel', wordIds: [id(1), id(2), id(3)] })
    renderAt('/')
    const card = await deckCard('Travel')
    expect(card).toHaveTextContent('New3')
    expect(card).toHaveTextContent('Total3')
    expect(within(card).getByRole('link', { name: 'Words in Travel' })).toHaveAttribute(
      'href',
      expect.stringContaining('/browse?deck='),
    )
  })

  it('shares one card between two decks holding the same word', async () => {
    const one = await deckRepo.createDeck({ name: 'One', wordIds: [id(1)] })
    await deckRepo.createDeck({ name: 'Two', wordIds: [id(1)] })
    const user = userEvent.setup()
    const review = renderAt(`/review/${one.id}`)
    await user.click(await screen.findByRole('button', { name: /^Show answer/ }))
    await user.click(screen.getByRole('button', { name: /^Easy/ }))
    await waitFor(async () => {
      expect(await db.reviewLogs.count()).toBe(1)
    })
    review.unmount()

    renderAt('/')
    // Studied through "One", so "Two" has nothing new left either.
    expect(await deckCard('Two')).toHaveTextContent('New0')
    expect(await db.cards.count()).toBe(1)
  })

  it('says a deck with no words has none', async () => {
    const deck = await deckRepo.createDeck({ name: 'Empty' })
    renderAt(`/review/${deck.id}`)
    expect(await screen.findByText('This deck has no words yet')).toBeInTheDocument()
  })
})

describe('when saving fails', () => {
  const diskFull = () => Promise.reject(new Error('disk full')) as never
  const lost = 'Your last action couldn’t be saved. Please try again.'

  it.each([
    ['en', 'New deck', 'Deck name', 'Create', 'Couldn’t save. Please try again.'],
    ['th', 'สร้างสำรับใหม่', 'ชื่อสำรับ', 'สร้าง', 'บันทึกไม่สำเร็จ'],
  ] as const)(
    'a new deck: the form stays, and says so (%s)',
    async (uiLanguage, newDeck, name, create, message) => {
      await settingsRepo.update({ uiLanguage })
      vi.spyOn(db.customDecks, 'add').mockImplementationOnce(diskFull)
      const user = userEvent.setup()
      renderAt('/')
      await user.click(await screen.findByRole('button', { name: newDeck }))
      await user.type(screen.getByRole('textbox', { name }), 'Travel')
      await user.click(screen.getByRole('button', { name: create }))
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(await decks()).toHaveLength(0)
    },
  )

  it('deleting a deck', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    vi.spyOn(db.customDecks, 'delete').mockImplementationOnce(diskFull)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/')
    await user.click(await screen.findByRole('button', { name: 'Delete Mine' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(lost)
    expect(await decks()).toHaveLength(1)
  })

  it('ignoring words: the selection is kept to try again', async () => {
    vi.spyOn(db.ignoredWords, 'bulkAdd').mockImplementationOnce(diskFull)
    const user = userEvent.setup()
    renderAt('/browse')
    await user.click(await screen.findByRole('checkbox', { name: 'Select word00' }))
    await user.click(button('Ignore'))
    expect(await screen.findByRole('alert')).toHaveTextContent(lost)
    expect(check('Select word00')).toBeChecked()
    expect(await db.ignoredWords.count()).toBe(0)
  })

  it('dismissing the welcome card', async () => {
    vi.spyOn(db.settings, 'put').mockImplementationOnce(diskFull)
    const user = userEvent.setup()
    renderAt('/')
    await user.click(await screen.findByRole('button', { name: 'Got it' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(lost)
  })
})
