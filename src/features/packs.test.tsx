/**
 * An optional local data pack in the screens: when one is loaded its deck and
 * word list appear and work; when none is, nothing of it does.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { settingsRepo } from '../db/index.ts'
import { resetDatabase } from '../db/test-utils.ts'
import { I18nProvider } from '../i18n/index.ts'
import { makePack } from '../lib/packs/testFixtures.ts'
import { useTranslations } from '../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../lib/translations/validateTranslations.ts'
import { mergePacks } from '../lib/vocab/mergePacks.ts'
import { makeEntries, makeVocab } from '../lib/vocab/testFixtures.ts'
import { useVocab } from '../lib/vocab/useVocab.ts'
import { TestRouter } from '../test-router.tsx'
import BrowsePage from './browse/BrowsePage.tsx'
import HomePage from './decks/HomePage.tsx'
import ReviewPage from './review/ReviewPage.tsx'

vi.mock('../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const OXFORD = makeEntries('3000', 'A1', 2)
const PACK = makePack('extra', 3)
// The pack's own entry for its first word has a sense, kept apart from a note.
const first = PACK.vocab[0]
if (first === undefined) throw new Error('empty pack')
PACK.vocab[0] = { ...first, sense: 'FIRST MEANING' }

function setVocab(withPack: boolean) {
  const base = makeVocab(OXFORD)
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: withPack ? mergePacks(base, [PACK]) : base,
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
}

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
})

const inApp = (ui: React.ReactElement, path = '/') =>
  render(
    <I18nProvider>
      <TestRouter initialEntries={[path]}>{ui}</TestRouter>
    </I18nProvider>,
  )
const deckTitles = async () =>
  (await screen.findAllByRole('heading', { level: 3 })).map((heading) => heading.textContent)

describe('Home', () => {
  it('shows the six Oxford decks and nothing else without a pack', async () => {
    setVocab(false)
    inApp(<HomePage />)
    expect(await deckTitles()).toEqual([
      'Oxford 3000 · A1',
      'Oxford 3000 · A2',
      'Oxford 3000 · B1',
      'Oxford 3000 · B2',
      'Oxford 5000 · B1–B2',
      'Oxford 5000 · C1',
    ])
  })

  it('adds the pack’s deck after them, with its word count', async () => {
    setVocab(true)
    inApp(<HomePage />)
    const titles = await deckTitles()
    expect(titles).toHaveLength(7)
    expect(titles.at(-1)).toBe('Pack extra · C1')
    const item = (await screen.findByRole('heading', { name: 'Pack extra · C1' })).closest('li')
    expect(item).toHaveTextContent('Total3')
    expect(item).toHaveTextContent('New3')
  })
})

describe('Browse', () => {
  const select = (name: string) => screen.getByRole('combobox', { name })
  const options = (name: string) =>
    within(select(name))
      .getAllByRole('option')
      .map((option) => option.textContent)

  it('offers no list or deck of a pack without one', async () => {
    setVocab(false)
    inApp(<BrowsePage />, '/browse')
    await screen.findByRole('searchbox')
    expect(options('Word list')).toEqual(['Any', 'Oxford 3000'])
    expect(options('In deck').some((name) => name.includes('Pack'))).toBe(false)
  })

  it('offers the pack’s list and deck, filters by them, and names the list in the word panel', async () => {
    const user = userEvent.setup()
    setVocab(true)
    inApp(<BrowsePage />, '/browse')
    await screen.findByRole('searchbox')
    expect(options('Word list')).toEqual(['Any', 'Oxford 3000', 'Pack extra'])
    expect(options('In deck')).toContain('Pack extra · C1')

    await user.selectOptions(select('Word list'), 'Pack extra')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('3 words')
    })
    await user.click(screen.getByRole('button', { name: /^extraword1/ }))
    const panel = await screen.findByRole('dialog')
    expect(panel).toHaveTextContent('Pack extra')
    // The sense is its own field, shown apart from the note.
    expect(panel).toHaveTextContent('FIRST MEANING')
  })

  it('opens from a link to the pack’s list', async () => {
    setVocab(true)
    inApp(<BrowsePage />, '/browse?list=extra')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('3 words')
    })
  })
})

describe('a pack word with a template headword', () => {
  const template = {
    display: 'zig sth off',
    also: ['zig off sth'],
    speech: 'zig something off',
    word: 'zig sth off or zig off sth',
  }

  function setTemplate() {
    const second = PACK.vocab[1]
    if (second === undefined) throw new Error('empty pack')
    const vocab = mergePacks(makeVocab(OXFORD), [{ ...PACK, vocab: [{ ...second, ...template }] }])
    vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: vocab, retry: vi.fn() })
    vi.mocked(useTranslations).mockReturnValue({
      status: 'ready',
      data: createLoadedTranslations({
        [second.id]: {
          thai: 'คำ',
          exampleEn: 'Please zig the meeting off today.',
          exampleTh: 'ประโยคตัวอย่าง',
          exampleMark: 'zig ... off',
          verified: false,
        },
      }),
      retry: vi.fn(),
    })
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(window, 'speechSynthesis')
  })

  it('shows the first form in Browse and the panel, with the rest, the source and the example', async () => {
    const speak = vi.fn()
    Object.defineProperty(window, 'speechSynthesis', {
      value: { getVoices: () => [{ lang: 'en-US' }], speak, cancel: vi.fn() },
      configurable: true,
    })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string
        lang = ''
        voice: unknown = null
        constructor(text: string) {
          this.text = text
        }
      },
    )
    const user = userEvent.setup()
    setTemplate()
    inApp(<BrowsePage />, '/browse?list=extra')

    const row = await screen.findByRole('button', { name: /^zig sth off/ })
    expect(row).toHaveTextContent('also: zig off sth')
    expect(row).not.toHaveTextContent('zig sth off or zig off sth')

    await user.click(row)
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByRole('heading', { level: 2 })).toHaveTextContent('zig sth off')
    expect(panel).toHaveTextContent('also: zig off sth')
    // The source's own wording stays visible.
    expect(panel).toHaveTextContent('zig sth off or zig off sth')
    expect(panel).toHaveTextContent('Please zig the meeting off today.')
    expect(panel).toHaveTextContent('ประโยคตัวอย่าง')

    await user.click(within(panel).getByRole('button', { name: 'Pronounce zig sth off' }))
    expect((speak.mock.calls[0]?.[0] as { text: string }).text).toBe('zig something off')
  })
})

describe('Review', () => {
  it('studies the pack’s deck, and shows the sense of a word', async () => {
    setVocab(true)
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/review/extra-c1']}>
          <Routes>
            <Route path="review/:deckId" element={<ReviewPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>,
    )
    expect(await screen.findByRole('button', { name: /^Show answer/ })).toBeInTheDocument()
    expect(document.querySelector('p[lang="en"]')?.textContent).toMatch(/^extraword/)
  })
})
