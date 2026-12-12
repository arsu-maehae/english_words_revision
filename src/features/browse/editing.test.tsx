import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { db, settingsRepo, wordEditRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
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
const VOCAB = makeVocab([word('cat'), word('zoo')])
const SHIPPED = {
  '3000-cat': { thai: 'แมว', exampleEn: 'The cat sleeps.', exampleTh: 'แมวนอน', verified: false },
}

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: VOCAB, retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations(SHIPPED),
    retry: vi.fn(),
  })
})
afterEach(() => {
  vi.restoreAllMocks()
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

const openWord = async (w: string) => {
  renderAt(`/browse?word=3000-${w}`)
  return screen.findByRole('dialog', { name: w })
}
const field = (name: string) => screen.getByRole('textbox', { name })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const edit = (wordId: string) => wordEditRepo.get(wordId)
const exportButton = () => button(/^Export my edits/)

describe('editing a translation', () => {
  it('saves only what changed, marks the word edited, and shows the new text', async () => {
    const user = userEvent.setup()
    const panel = await openWord('cat')
    await user.click(button('Edit translation'))
    expect(field('Thai meaning')).toHaveFocus()
    expect(field('Thai meaning')).toHaveValue('แมว')
    await user.clear(field('Thai meaning'))
    await user.type(field('Thai meaning'), 'เหมียว')
    await user.click(screen.getByRole('checkbox', { name: 'I have checked this translation' }))
    await user.click(button('Save'))

    expect(await within(panel).findByText('เหมียว')).toBeInTheDocument()
    expect(await edit('3000-cat')).toMatchObject({ thai: 'เหมียว', verified: true })
    expect(await edit('3000-cat')).not.toHaveProperty('exampleEn')
    expect(within(panel).getByText('Edited by you')).toBeInTheDocument()
    expect(within(panel).getByText('Verified')).toBeInTheDocument()
    expect(button('Edit translation')).toHaveFocus()
    expect(exportButton()).toHaveTextContent('(1)')
  })

  it('shows inline errors and saves nothing until they are fixed', async () => {
    const user = userEvent.setup()
    await openWord('cat')
    await user.click(button('Edit translation'))
    await user.clear(field('Thai meaning'))
    await user.type(field('Thai meaning'), 'cat')
    await user.clear(field('English example'))
    await user.type(field('English example'), 'cat '.repeat(16).trim())
    await user.click(button('Save'))

    expect(field('Thai meaning')).toHaveAccessibleDescription('This must be written in Thai.')
    expect(field('English example')).toHaveAccessibleDescription(
      'Keep the example to 15 words or fewer.',
    )
    expect(field('Thai meaning')).toHaveAttribute('aria-invalid', 'true')
    expect(await db.wordEdits.count()).toBe(0)

    await user.clear(field('Thai meaning'))
    await user.type(field('Thai meaning'), 'ก')
    expect(field('Thai meaning')).toHaveAttribute('aria-invalid', 'false')
  })

  it('"Reset to original" asks first, then deletes the edit', async () => {
    await wordEditRepo.put({ wordId: '3000-cat', thai: 'เหมียว', updatedAt: 1 })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    const panel = await openWord('cat')

    await user.click(button('Reset to original'))
    expect(confirm).toHaveBeenCalledOnce()
    expect(await db.wordEdits.count()).toBe(1) // cancelled

    await user.click(button('Reset to original'))
    expect(await within(panel).findByText('แมว')).toBeInTheDocument()
    expect(await db.wordEdits.count()).toBe(0)
    expect(screen.queryByRole('button', { name: 'Reset to original' })).not.toBeInTheDocument()
  })

  it('saving the original text back removes the edit', async () => {
    await wordEditRepo.put({ wordId: '3000-cat', thai: 'เหมียว', updatedAt: 1 })
    const user = userEvent.setup()
    await openWord('cat')
    await user.click(button('Edit translation'))
    await user.clear(field('Thai meaning'))
    await user.type(field('Thai meaning'), 'แมว')
    await user.click(button('Save'))
    await waitFor(async () => {
      expect(await db.wordEdits.count()).toBe(0)
    })
  })

  it('Escape in the form asks before dropping changes, then leaves only the form', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    await openWord('cat')
    await user.click(button('Edit translation'))
    await user.type(field('Thai meaning'), 'ๆ')
    await user.keyboard('{Escape}')
    expect(field('Thai meaning')).toHaveValue('แมวๆ') // kept
    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('textbox', { name: 'Thai meaning' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('asks before closing the panel with unsaved changes', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    await openWord('cat')
    await user.click(button('Edit translation'))
    await user.type(field('Thai meaning'), 'ๆ')
    await user.click(button('Close'))
    expect(screen.getByRole('dialog')).toBeInTheDocument() // kept
    await user.click(button('Close'))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(confirm).toHaveBeenCalledTimes(2)
  })
})

describe('translating a word that awaits translation', () => {
  async function translateZoo(user: ReturnType<typeof userEvent.setup>) {
    await openWord('zoo')
    await user.click(button('Add translation'))
    await user.type(field('Thai meaning'), 'สวนสัตว์')
    await user.click(button('Save'))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  }

  it('makes it count as translated in Browse', async () => {
    const user = userEvent.setup()
    await translateZoo(user)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByText('Awaiting translation')).not.toBeInTheDocument()
    expect(within(dialog).getByText('สวนสัตว์')).toBeInTheDocument()
  })

  it('counts on Home and is studied in review', async () => {
    await wordEditRepo.put({ wordId: '3000-zoo', thai: 'สวนสัตว์', updatedAt: 1 })
    const home = renderAt('/')
    const card = (await screen.findByRole('heading', { name: 'Oxford 3000 · A1' })).closest('li')
    expect(card).toHaveTextContent('New2')
    expect(card).not.toHaveTextContent('awaiting')
    home.unmount()

    renderAt('/review/oxford-3000-a1')
    expect(await screen.findByRole('button', { name: /^Show answer/ })).toBeInTheDocument()
    expect(screen.getByText('New').nextElementSibling).toHaveTextContent('2')
  })

  it('an edit with no Thai still counts as awaiting', async () => {
    const user = userEvent.setup()
    await openWord('zoo')
    await user.click(button('Add translation'))
    await user.type(field('English example'), 'The zoo is big.')
    await user.click(button('Save'))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog')).getByText('This word has no Thai translation yet.'),
    ).toBeInTheDocument()
    expect(await edit('3000-zoo')).toMatchObject({ exampleEn: 'The zoo is big.' })
  })
})

describe('export', () => {
  it('downloads edits.json with only words in the vocabulary', async () => {
    await wordEditRepo.put({ wordId: '3000-cat', verified: true, updatedAt: 1 })
    await wordEditRepo.put({ wordId: 'gone', thai: 'ก', updatedAt: 2 })
    let blob: Blob | undefined
    let fileName = ''
    URL.createObjectURL = vi.fn((value: Blob) => {
      blob = value
      return 'blob:x'
    })
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      fileName = this.download
    })
    const user = userEvent.setup()
    renderAt('/browse')
    await user.click(await screen.findByRole('button', { name: 'Export my edits (1)' }))

    expect(fileName).toBe('edits.json')
    const file = JSON.parse((await blob?.text()) ?? '') as { exportedAt: string; edits: unknown }
    expect(file.edits).toEqual({ '3000-cat': { verified: true } })
    expect(new Date(file.exportedAt).toISOString()).toBe(file.exportedAt)
  })

  it('is disabled with nothing to export', async () => {
    renderAt('/browse')
    expect(await screen.findByRole('button', { name: 'Export my edits (0)' })).toBeDisabled()
  })
})
