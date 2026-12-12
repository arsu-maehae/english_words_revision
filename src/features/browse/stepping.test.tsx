import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useNavigate } from 'react-router-dom'
import { db, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { TestRouter } from '../../test-router.tsx'
import BrowsePage from './BrowsePage.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

// 60 words, so that stepping can cross a page (50 per page).
const WORDS = Array.from({ length: 60 }, (_, i) => {
  const word = `word${String(i).padStart(2, '0')}`
  return makeEntry({ id: `3000-${word}`, word, level: 'A1', list: '3000', pos: ['noun'] })
})
// The odd-numbered words await translation.
const TRANSLATIONS = Object.fromEntries(
  WORDS.filter((_, i) => i % 2 === 0).map((w) => [w.id, { thai: 'คำ', verified: false }]),
)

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
})
// A page of 50 rows is slow to render and query in jsdom.
vi.setConfig({ testTimeout: 20_000 })

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="url">{`${location.pathname}${location.search}`}</span>
      <button
        type="button"
        onClick={() => {
          void navigate(-1)
        }}
      >
        browser back
      </button>
    </>
  )
}

function renderBrowse(...entries: string[]) {
  return render(
    <I18nProvider>
      <TestRouter initialEntries={entries.length === 0 ? ['/browse'] : entries}>
        <BrowsePage />
        <Probe />
      </TestRouter>
    </I18nProvider>,
  )
}

type User = ReturnType<typeof userEvent.setup>
const url = () => screen.getByTestId('url').textContent
const dialog = () => screen.getByRole('dialog')
const title = () => within(dialog()).getByRole('heading', { level: 2 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const thaiField = () => screen.getByRole('textbox', { name: 'Thai meaning' })
/** The panel's own buttons: the pagination behind it also says Previous and Next. */
const inPanel = (name: string | RegExp) => within(dialog()).getByRole('button', { name })
const previousButton = () => inPanel(/Previous/)
const nextButton = () => inPanel(/^Next/)
/** The Probe's button is inert behind the modal, so it is clicked directly. */
const back = () => {
  screen.getByRole('button', { name: 'browser back', hidden: true }).click()
}
const openRow = async (user: User, word: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${word}noun`) }))
  return screen.findByRole('dialog')
}

describe('stepping through the results', () => {
  it('shows the position and moves with the buttons', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word00')
    expect(dialog()).toHaveTextContent('1 of 60')
    expect(previousButton()).toBeDisabled()
    await user.click(nextButton())
    expect(title()).toBe('word01')
    expect(dialog()).toHaveTextContent('2 of 60')
    await user.click(previousButton())
    expect(title()).toBe('word00')
  })

  it('moves with J, K and the arrow keys, but not while typing', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word04')
    await user.keyboard('j')
    expect(title()).toBe('word05')
    await user.keyboard('{ArrowRight}')
    expect(title()).toBe('word06')
    await user.keyboard('k')
    await user.keyboard('{ArrowLeft}')
    expect(title()).toBe('word04')

    await user.click(button('Edit translation'))
    await user.type(thaiField(), 'jk')
    await user.keyboard('{ArrowLeft}')
    expect(title()).toBe('word04')
  })

  it('goes across pages, and closing lands on the row of the last word', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word49')
    await user.click(nextButton())
    expect(dialog()).toHaveTextContent('51 of 60')
    expect(url()).toContain('page=2')
    await user.click(button('Close'))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(button(/^word50noun/)).toHaveFocus()
    })
    expect(url()).toBe('/browse?page=2')
  })

  it('keeps one history entry, so Back closes the panel after many steps', async () => {
    const user = userEvent.setup()
    renderBrowse('/', '/browse')
    await openRow(user, 'word00')
    await user.keyboard('jjj')
    back()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(url()).toBe('/browse')
  })

  it('only steps through the filtered results, as they were when the panel opened', async () => {
    const user = userEvent.setup()
    renderBrowse('/browse?status=awaiting')
    await openRow(user, 'word01')
    expect(dialog()).toHaveTextContent('1 of 30')
    await user.click(button('Add translation'))
    await user.type(thaiField(), 'ก')
    await user.click(button('Save'))
    await screen.findByText('Saved.')
    // word01 is no longer awaiting, but the list being walked does not shift.
    expect(dialog()).toHaveTextContent('1 of 30')
    await user.click(nextButton())
    expect(title()).toBe('word03')
  })
})

describe('Save and next', () => {
  it('saves, moves on, and opens the next word ready to edit', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word00')
    await user.click(button('Edit translation'))
    await user.click(screen.getByRole('checkbox', { name: 'I have checked this translation' }))
    await user.click(button('Save and next'))

    await waitFor(() => {
      expect(title()).toBe('word01')
    })
    await waitFor(() => {
      expect(thaiField()).toHaveFocus()
    })
    expect(dialog()).toHaveTextContent('Saved the previous word.')
    expect((await db.wordEdits.get('3000-word00'))?.verified).toBe(true)

    // Saving nothing just moves on.
    await user.click(button('Save and next'))
    await waitFor(() => {
      expect(title()).toBe('word02')
    })
    expect(await db.wordEdits.count()).toBe(1)
  })

  it('does not move on from invalid input, and is not offered on the last word', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word00')
    await user.click(button('Edit translation'))
    await user.clear(thaiField())
    await user.click(button('Save and next'))
    expect(title()).toBe('word00')
    expect(thaiField()).toHaveAttribute('aria-invalid', 'true')
  })

  it('a plain Next afterwards does not open the form', async () => {
    const user = userEvent.setup()
    renderBrowse('/browse?page=2')
    await openRow(user, 'word58')
    await user.click(button('Edit translation'))
    await user.click(button('Save and next'))
    await waitFor(() => {
      expect(title()).toBe('word59')
    })
    expect(screen.queryByRole('button', { name: 'Save and next' })).not.toBeInTheDocument()
    await user.click(button('Cancel'))
    await user.click(previousButton())
    expect(screen.queryByRole('textbox', { name: 'Thai meaning' })).not.toBeInTheDocument()
  })
})

describe('unsaved changes', () => {
  const startTyping = async (user: User) => {
    await user.click(button('Edit translation'))
    await user.type(thaiField(), 'ๆ')
  }

  it('Back asks first: stay, or leave and discard', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    renderBrowse('/', '/browse')
    await openRow(user, 'word00')
    await startTyping(user)

    back()
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledOnce()
    })
    expect(confirm.mock.calls[0]?.[0]).toBe('Discard your unsaved changes?')
    expect(thaiField()).toHaveValue('คำๆ')
    expect(url()).toBe('/browse?word=3000-word00')

    back()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(url()).toBe('/browse') // the panel closed; still on Browse
    expect(await db.wordEdits.count()).toBe(0)
  })

  it.each([
    ['Next', () => nextButton()],
    ['Close', () => button('Close')],
  ])('%s asks too, and cancelling keeps what was typed', async (_name, control) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word00')
    await startTyping(user)
    await user.click(control())
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledOnce()
    })
    expect(title()).toBe('word00')
    expect(thaiField()).toHaveValue('คำๆ')
  })

  it('asks nothing once saved', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word00')
    await startTyping(user)
    await user.click(button('Save'))
    await screen.findByText('Saved.')
    await user.click(nextButton())
    expect(title()).toBe('word01')
    expect(confirm).not.toHaveBeenCalled()
  })

  it('warns before the tab is closed or reloaded, only while there are changes', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await openRow(user, 'word00')
    const unload = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(unload()).toBe(false)
    await startTyping(user)
    expect(unload()).toBe(true)
  })
})
