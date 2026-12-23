import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ThemeSync from '../../components/ThemeSync.tsx'
import { db, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { newStoredCard } from '../../lib/scheduler/scheduler.ts'
import { THEME_STORAGE_KEY } from '../../lib/theme/theme.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makePack } from '../../lib/packs/testFixtures.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { TestRouter } from '../../test-router.tsx'
import { clearWriteError } from '../../components/writeError.ts'
import WriteErrorBanner from '../../components/WriteErrorBanner.tsx'
import SettingsPage from './SettingsPage.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const WORDS = ['cat', 'dog', 'eel'].map((word) => makeEntry({ id: `3000-${word}`, word }))

/** A stand-in for the operating system's dark setting. */
function fakeSystem(dark: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', () => query)
  return (next: boolean) => {
    query.matches = next
    for (const listener of listeners) listener()
  }
}
const isDark = () => document.documentElement.classList.contains('dark')

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: makeVocab(WORDS), retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations({
      '3000-cat': { thai: 'แมว', verified: false },
      '3000-dog': { thai: 'หมา', verified: true },
    }),
    retry: vi.fn(),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

async function renderSettings() {
  const view = render(
    <I18nProvider>
      <ThemeSync />
      <WriteErrorBanner />
      <TestRouter initialEntries={['/settings']}>
        <SettingsPage />
      </TestRouter>
    </I18nProvider>,
  )
  await screen.findByRole('heading', { name: 'Settings' })
  return view
}

const radio = (name: string) => screen.getByRole('radio', { name })
const newCards = () => screen.getByRole('spinbutton', { name: 'New cards per day' })
const maxReviews = () => screen.getByRole('spinbutton', { name: 'Maximum reviews per day' })
const stored = () => settingsRepo.get()

describe('study settings', () => {
  it('saves a valid number by itself and says so', async () => {
    const user = userEvent.setup()
    await renderSettings()
    await user.clear(newCards())
    await user.type(newCards(), '35')
    await waitFor(async () => {
      expect((await stored()).newCardsPerDay).toBe(35)
    })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })

  it('confirms beside the section that was changed, in the page itself', async () => {
    const user = userEvent.setup()
    await renderSettings()
    await user.click(radio('Dark'))
    const note = await screen.findByText('Saved')
    expect(screen.getByRole('region', { name: 'Language and theme' })).toContainElement(note)
    expect(note).toHaveAttribute('aria-live', 'polite')
    expect(note).not.toHaveClass('fixed')
    await user.click(radio('Both'))
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Study' })).toHaveTextContent('Saved')
    })
  })

  it.each(['2001', '-1', '1.5', ''])('never saves "%s" as new cards', async (text) => {
    const user = userEvent.setup()
    await renderSettings()
    await user.clear(maxReviews())
    await user.type(maxReviews(), '50{Enter}')
    await user.clear(newCards())
    if (text !== '') await user.type(newCards(), text.slice(0, -1))
    // Set the last character in one go, so no valid prefix is left pending.
    fireEvent.change(newCards(), { target: { value: text } })
    await user.tab()
    expect(newCards()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number from 0 to 2000.')
    expect((await stored()).maxReviewsPerDay).toBe(50)
    expect([20, Number(text.slice(0, -1))]).toContain((await stored()).newCardsPerDay)
    expect((await stored()).newCardsPerDay).toBeLessThanOrEqual(2000)
  })

  it('accepts up to 2000 new cards, keeps them, and leaves progress as it was', async () => {
    await db.cards.add(newStoredCard('3000-cat', 'en-th', 0))
    await db.reviewLogs.add({ cardId: '3000-cat:en-th', reviewedAt: 1 } as never)
    const progress = async () => [await db.cards.toArray(), await db.reviewLogs.toArray()]
    const before = await progress()
    const user = userEvent.setup()
    const view = await renderSettings()
    expect(newCards()).toHaveValue(20)
    expect(newCards()).toHaveAttribute('max', '2000')
    expect(screen.getByText('0 to 2000')).toBeInTheDocument()
    await user.clear(newCards())
    await user.type(newCards(), '2000{Enter}')
    await waitFor(async () => {
      expect((await stored()).newCardsPerDay).toBe(2000)
    })
    view.unmount()
    await renderSettings()
    expect(newCards()).toHaveValue(2000)
    expect(await progress()).toEqual(before)
  })

  it('accepts 0 and 1000 reviews, and keeps them after reloading', async () => {
    const user = userEvent.setup()
    const view = await renderSettings()
    await user.clear(maxReviews())
    await user.type(maxReviews(), '1000')
    // Leaving the page at once must not lose it.
    view.unmount()
    await waitFor(async () => {
      expect((await stored()).maxReviewsPerDay).toBe(1000)
    })
    await renderSettings()
    expect(maxReviews()).toHaveValue(1000)
  })

  it('saves the retention slider as a fraction', async () => {
    await renderSettings()
    const slider = screen.getByRole('slider', { name: 'Desired retention' })
    expect(slider).toHaveValue('90')
    expect(slider).toHaveAttribute('min', '70')
    expect(slider).toHaveAttribute('max', '97')
    fireEvent.change(slider, { target: { value: '85' } })
    expect(slider).toHaveAttribute('aria-valuetext', '85%')
    await waitFor(async () => {
      expect((await stored()).desiredRetention).toBe(0.85)
    })
  })

  it('always keeps at least one direction', async () => {
    const user = userEvent.setup()
    await renderSettings()
    await user.click(radio('Both'))
    await waitFor(async () => {
      expect((await stored()).directions).toEqual(['en-th', 'th-en'])
    })
    await user.click(radio('Thai → English'))
    await waitFor(async () => {
      expect((await stored()).directions).toEqual(['th-en'])
    })
  })
})

describe('when saving fails', () => {
  const diskFull = () => Promise.reject(new Error('disk full')) as never
  const lost = 'Your last action couldn’t be saved. Please try again.'
  afterEach(() => {
    vi.restoreAllMocks()
    clearWriteError()
  })

  it('a setting: says so, and does not claim "Saved"', async () => {
    const user = userEvent.setup()
    await renderSettings()
    vi.spyOn(db.settings, 'put').mockImplementationOnce(diskFull)
    await user.click(radio('Dark'))
    expect(await screen.findByRole('alert')).toHaveTextContent(lost)
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
  })

  it('resetting progress: says so instead of doing nothing', async () => {
    const user = userEvent.setup()
    await renderSettings()
    vi.spyOn(db.cards, 'clear').mockImplementationOnce(diskFull)
    await user.click(screen.getByRole('button', { name: 'Reset study progress' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox'), 'RESET')
    await user.click(within(dialog).getByRole('button', { name: 'Reset study progress' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(lost)
  })
})

describe('language and theme', () => {
  it('changes the language at once, <html lang> too', async () => {
    const user = userEvent.setup()
    await renderSettings()
    await user.click(radio('ไทย'))
    expect(await screen.findByRole('heading', { name: 'ตั้งค่า' })).toBeInTheDocument()
    // Set by an effect, which can run a moment after the heading appears.
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('th')
    })
    expect((await stored()).uiLanguage).toBe('th')
  })

  it('applies the theme, and follows the system live only on "System"', async () => {
    const setSystemDark = fakeSystem(false)
    const user = userEvent.setup()
    await renderSettings()
    await waitFor(() => {
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    })
    expect(isDark()).toBe(false)
    setSystemDark(true)
    expect(isDark()).toBe(true)

    await user.click(radio('Light'))
    await waitFor(() => {
      expect(isDark()).toBe(false)
    })
    setSystemDark(false)
    setSystemDark(true)
    expect(isDark()).toBe(false)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')

    await user.click(radio('Dark'))
    await waitFor(() => {
      expect(isDark()).toBe(true)
    })
    setSystemDark(false)
    expect(isDark()).toBe(true)
  })
})

describe('about', () => {
  it('counts translated, verified and all words, and credits OUP', async () => {
    await db.wordEdits.add({ wordId: '3000-eel', thai: 'ปลาไหล', verified: true, updatedAt: 1 })
    await renderSettings()
    const about = screen.getByRole('region', { name: 'About' })
    const figure = (label: string) =>
      within(about).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent
    await waitFor(() => {
      expect(figure('Translated')).toBe('3')
    })
    expect(figure('Verified')).toBe('2')
    expect(figure('Total words')).toBe('3')
    expect(about).toHaveTextContent('not affiliated with or endorsed by OUP')
    expect(about).toHaveTextContent('AI-assisted')
    expect(about).toHaveTextContent(/Version \d+\.\d+\.\d+/)
    expect(within(about).getByRole('link')).toHaveAttribute(
      'href',
      'https://github.com/arsu-maehae/english_words_revision',
    )
  })
})

describe('about, the IELTS list notice', () => {
  it('is not shown on a site without the IELTS pack', async () => {
    await renderSettings()
    const about = screen.getByRole('region', { name: 'About' })
    expect(about).not.toHaveTextContent('IELTS')
    expect(about).not.toHaveTextContent('Interpass')
  })

  it('credits Interpass, says the licence differs and that the Thai is not human-verified', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('ielts')]),
      retry: vi.fn(),
    })
    await renderSettings()
    const about = screen.getByRole('region', { name: 'About' })
    expect(about).toHaveTextContent('credited to Interpass (interpass.in.th)')
    expect(about).toHaveTextContent('not covered by this project’s MIT licence')
    expect(about).toHaveTextContent('AI-assisted and have not been checked by a person')
    expect(about).toHaveTextContent('removed on request')
    expect(about).toHaveTextContent(
      'example sentences of the IELTS C1 words are AI-written and have not been verified',
    )
  })

  it('is not shown for another pack', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('extra')]),
      retry: vi.fn(),
    })
    await renderSettings()
    expect(screen.getByRole('region', { name: 'About' })).not.toHaveTextContent('Interpass')
  })
})

describe('about, the One-Ielts list notice', () => {
  it('is not shown on a site without that pack', async () => {
    await renderSettings()
    expect(screen.getByRole('region', { name: 'About' })).not.toHaveTextContent('One-Ielts')
  })

  it('says it is the owner’s own list, and that its Thai and examples are AI-written, with no credit', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('ielts-reading')]),
      retry: vi.fn(),
    })
    await renderSettings()
    const about = screen.getByRole('region', { name: 'About' })
    expect(about).toHaveTextContent('The One-Ielts word list (302 words)')
    expect(about).toHaveTextContent('own word list from IELTS reading practice')
    expect(about).toHaveTextContent(
      'Thai meanings and example sentences are AI-written and have not been verified',
    )
    expect(about).not.toHaveTextContent('Interpass')
    expect(about).not.toHaveTextContent('MIT licence')
  })

  it('is shown beside the IELTS C1 notice, each only for its own pack', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('ielts'), makePack('ielts-reading')]),
      retry: vi.fn(),
    })
    await renderSettings()
    const about = screen.getByRole('region', { name: 'About' })
    expect(about).toHaveTextContent('credited to Interpass')
    expect(about).toHaveTextContent('The One-Ielts word list')
  })

  it('is not shown for the IELTS C1 pack alone', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('ielts')]),
      retry: vi.fn(),
    })
    await renderSettings()
    expect(screen.getByRole('region', { name: 'About' })).not.toHaveTextContent('One-Ielts')
  })
})

describe('about, the Idiom list notice', () => {
  it('is not shown without that pack, nor beside the other packs', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('ielts'), makePack('ielts-reading')]),
      retry: vi.fn(),
    })
    await renderSettings()
    expect(screen.getByRole('region', { name: 'About' })).not.toHaveTextContent('Idiom list')
  })

  it('says it is an own list whose definitions and examples are AI-written, with no credit', async () => {
    vi.mocked(useVocab).mockReturnValue({
      status: 'ready',
      data: makeVocab(WORDS, [makePack('idioms')]),
      retry: vi.fn(),
    })
    await renderSettings()
    const about = screen.getByRole('region', { name: 'About' })
    expect(about).toHaveTextContent('The Idiom list (800 expressions) is an own word list')
    expect(about).toHaveTextContent(
      'definitions, translations and examples are AI-written and have not been verified by a human',
    )
    expect(about).not.toHaveTextContent('Interpass')
    expect(about).not.toHaveTextContent('One-Ielts')
  })
})

describe('danger zone', () => {
  async function seed() {
    await db.cards.add(newStoredCard('3000-cat', 'en-th', 0))
    await db.reviewLogs.bulkAdd([
      { cardId: '3000-cat:en-th' },
      { cardId: '3000-cat:en-th' },
    ] as never)
    await db.customDecks.add({
      id: 'd',
      name: 'Mine',
      description: '',
      wordIds: ['3000-cat'],
      createdAt: 1,
    })
    await db.wordEdits.add({ wordId: '3000-dog', thai: 'สุนัข', updatedAt: 1 })
    await db.ignoredWords.add({ wordId: '3000-eel', ignoredAt: 1 })
    await settingsRepo.update({ newCardsPerDay: 5 })
  }
  const counts = async () => [
    await db.cards.count(),
    await db.reviewLogs.count(),
    await db.customDecks.count(),
    await db.wordEdits.count(),
    await db.ignoredWords.count(),
  ]
  const dialog = () => screen.getByRole('dialog')
  const confirmButton = (name: string) => within(dialog()).getByRole('button', { name })

  it('resets progress only after RESET is typed, keeping everything else', async () => {
    await seed()
    const user = userEvent.setup()
    await renderSettings()
    await user.click(screen.getByRole('button', { name: 'Reset study progress' }))
    await screen.findByRole('dialog')
    expect(dialog()).toHaveTextContent('Cards: 1')
    expect(dialog()).toHaveTextContent('Reviews in your history: 2')
    expect(dialog()).not.toHaveTextContent('My decks')

    const field = within(dialog()).getByRole('textbox', { name: 'Type RESET to confirm' })
    expect(confirmButton('Reset study progress')).toBeDisabled()
    await user.type(field, 'reset{Enter}')
    expect(await counts()).toEqual([1, 2, 1, 1, 1])
    await user.clear(field)
    await user.type(field, 'RESET')
    await user.click(confirmButton('Reset study progress'))

    expect(await screen.findByText('Study progress reset.')).toBeInTheDocument()
    expect(await counts()).toEqual([0, 0, 1, 1, 1])
    expect((await stored()).newCardsPerDay).toBe(5)
  })

  it('deletes all data and puts the settings back', async () => {
    await seed()
    const user = userEvent.setup()
    await renderSettings()
    await user.click(screen.getByRole('button', { name: 'Delete all my data' }))
    await screen.findByRole('dialog')
    for (const line of [
      'Cards: 1',
      'Reviews in your history: 2',
      'My decks: 1',
      'Edited words: 1',
      'Ignored words: 1',
      'Your settings',
    ]) {
      expect(dialog()).toHaveTextContent(line)
    }
    await user.type(within(dialog()).getByRole('textbox'), 'RESET')
    await user.click(confirmButton('Delete all my data'))

    expect(await screen.findByText('All data deleted.')).toBeInTheDocument()
    expect(await counts()).toEqual([0, 0, 0, 0, 0])
    expect(await db.settings.count()).toBe(1)
    await waitFor(() => {
      expect(newCards()).toHaveValue(20)
    })
  })

  it('does nothing when cancelled', async () => {
    await seed()
    const user = userEvent.setup()
    await renderSettings()
    await user.click(screen.getByRole('button', { name: 'Delete all my data' }))
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await counts()).toEqual([1, 2, 1, 1, 1])
  })
})
