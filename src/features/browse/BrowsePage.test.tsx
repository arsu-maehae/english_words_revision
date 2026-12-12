import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useNavigate } from 'react-router-dom'
import { Rating } from 'ts-fsrs'
import { cardRepo, deckRepo, reviewRepo, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { newStoredCard, rate, schedulerConfig } from '../../lib/scheduler/scheduler.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import BrowsePage from './BrowsePage.tsx'
import { TestRouter } from '../../test-router.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const word = (w: string, extra: Partial<VocabEntry> = {}) =>
  makeEntry({ id: `3000-${w}`, word: w, level: 'A1', list: '3000', pos: ['noun'], ...extra })

const WORDS = [
  word('cat', { note: 'animal' }),
  word('steam', { level: 'B2' }),
  word('tea'),
  word('teach', { pos: ['verb'] }),
  word('zoo', { list: '5000', level: 'C1' }),
]
const THAI = {
  '3000-cat': {
    thai: 'แมว',
    exampleEn: 'The cat sleeps.',
    exampleTh: 'แมวนอน',
    verified: true,
  },
  '3000-tea': { thai: 'ชา', verified: false },
  '3000-teach': { thai: 'สอน', verified: false },
  '3000-steam': { thai: 'ไอน้ำ', verified: false },
}

function setData(entries: VocabEntry[] = WORDS) {
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: makeVocab(entries), retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations(THAI),
    retry: vi.fn(),
  })
}

/** Shows the current URL and offers the browser's Back button. */
function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="url">{location.search}</span>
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

function renderBrowse(search = '') {
  return render(
    <I18nProvider>
      <TestRouter initialEntries={[`/browse${search}`]}>
        <BrowsePage />
        <Probe />
      </TestRouter>
    </I18nProvider>,
  )
}

const url = () => screen.getByTestId('url').textContent
const params = () => new URLSearchParams(url())
const rows = () => {
  const list = screen.queryByRole('list', { name: 'Results' })
  if (!list) return []
  return within(list)
    .getAllByRole('listitem')
    .map((li) => li.querySelector('[lang="en"]')?.textContent ?? '')
}
const searchBox = () => screen.getByRole('searchbox', { name: 'Search English or Thai' })
const select = (name: string) => screen.getByRole('combobox', { name })
const row = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}(noun|verb)`) })
const ready = () => screen.findByRole('searchbox')
const back = () => screen.getByRole('button', { name: 'browser back' })

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  setData()
})

describe('search', () => {
  it('lists every word alphabetically, with the number of matches', async () => {
    renderBrowse()
    await ready()
    expect(rows()).toEqual(['cat', 'steam', 'tea', 'teach', 'zoo'])
    expect(screen.getByRole('status')).toHaveTextContent('5 words')
  })

  it('waits for typing to pause, then ranks starts-with above contains and updates the URL', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.type(searchBox(), 'TEA')
    expect(rows()).toHaveLength(5) // not yet: debounced
    await waitFor(() => {
      expect(rows()).toEqual(['tea', 'teach', 'steam'])
    })
    expect(params().get('q')).toBe('TEA')
    expect(screen.getByRole('status')).toHaveTextContent('3 words')
  })

  it('finds words by their Thai meaning', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.type(searchBox(), 'น้ำ')
    await waitFor(() => {
      expect(rows()).toEqual(['steam'])
    })
  })

  it('Back undoes a search and puts the old text in the box', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.type(searchBox(), 'tea')
    await waitFor(() => {
      expect(params().get('q')).toBe('tea')
    })
    await user.click(back())
    expect(searchBox()).toHaveValue('')
    expect(rows()).toHaveLength(5)
  })

  it('says so when nothing matches', async () => {
    renderBrowse('?q=xyz')
    await ready()
    expect(screen.getByText(/No words match/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 words')
  })
})

describe('rows', () => {
  it('show part of speech, note, level, Thai and status', async () => {
    renderBrowse()
    await ready()
    const cat = row('cat')
    expect(cat).toHaveTextContent('noun')
    expect(cat).toHaveTextContent('(animal)')
    expect(within(cat).getByLabelText('Level A1')).toBeInTheDocument()
    expect(within(cat).getByText('แมว')).toHaveAttribute('lang', 'th')
    expect(within(cat).getByText('Verified')).toBeInTheDocument()
    expect(within(row('zoo')).getByText('Awaiting translation')).toBeInTheDocument()
  })
})

describe('filters', () => {
  it('combine, are kept in the URL, and can be cleared', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.selectOptions(select('Level'), 'A1')
    await user.selectOptions(select('Part of speech'), 'noun')
    expect(rows()).toEqual(['cat', 'tea'])
    expect(params().get('level')).toBe('A1')
    expect(params().get('pos')).toBe('noun')
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(rows()).toHaveLength(5)
    expect(url()).toBe('')
  })

  it('by list and translation status', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.selectOptions(select('Translation'), 'awaiting')
    expect(rows()).toEqual(['zoo'])
    await user.selectOptions(select('Translation'), 'verified')
    expect(rows()).toEqual(['cat'])
    await user.selectOptions(select('Translation'), '')
    await user.selectOptions(select('Word list'), '5000')
    expect(rows()).toEqual(['zoo'])
  })

  it('by deck, built-in or custom', async () => {
    const deck = await deckRepo.createDeck({ name: 'Mine', wordIds: ['3000-teach'] })
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.selectOptions(select('In deck'), 'Mine')
    expect(rows()).toEqual(['teach'])
    expect(params().get('deck')).toBe(deck.id)
    await user.selectOptions(select('In deck'), 'Oxford 5000 · C1')
    expect(rows()).toEqual(['zoo'])
  })

  it('are applied from a shared link', async () => {
    renderBrowse('?level=A1&pos=verb')
    await ready()
    expect(rows()).toEqual(['teach'])
    expect(select('Level')).toHaveValue('A1')
  })

  it('collapse behind a button on mobile', async () => {
    const user = userEvent.setup()
    renderBrowse('?level=A1')
    await ready()
    const toggle = screen.getByRole('button', { name: 'Filters (1)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('pagination', () => {
  const many = Array.from({ length: 120 }, (_, i) => word(`w${String(i).padStart(3, '0')}`))

  it('shows 50 per page, keeps the page in the URL, and Back returns to it', async () => {
    setData(many)
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    expect(rows()).toHaveLength(50)
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(rows()[0]).toBe('w050')
    expect(params().get('page')).toBe('2')
    await user.click(back())
    expect(rows()[0]).toBe('w000')
  })

  it('a new filter or search goes back to page 1', async () => {
    setData(many)
    const user = userEvent.setup()
    renderBrowse('?page=3')
    await ready()
    expect(rows()).toHaveLength(20)
    await user.selectOptions(select('Level'), 'A1')
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(params().get('page')).toBeNull()
  })
})

describe('word detail panel', () => {
  it('opens from a row with every field, and closes back to that row', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    await user.click(row('cat'))
    const panel = await screen.findByRole('dialog', { name: 'cat' })
    expect(params().get('word')).toBe('3000-cat')
    for (const text of ['แมว', 'The cat sleeps.', 'แมวนอน', 'animal', 'Oxford 3000', '3000-cat']) {
      expect(within(panel).getByText(text)).toBeInTheDocument()
    }
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(params().get('word')).toBeNull()
    expect(row('cat')).toHaveFocus()
  })

  it('works from the keyboard, and Back closes it', async () => {
    const user = userEvent.setup()
    renderBrowse()
    await ready()
    row('tea').focus()
    await user.keyboard('{Enter}')
    const panel = await screen.findByRole('dialog', { name: 'tea' })
    expect(within(panel).getByRole('button', { name: 'Close' })).toHaveFocus()
    await user.click(back())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(row('tea')).toHaveFocus()
  })

  it('from a shared link, closing just removes the word from the URL', async () => {
    const user = userEvent.setup()
    renderBrowse('?q=cat&word=3000-cat')
    await user.click(await screen.findByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(url()).toBe('?q=cat')
  })

  it('says when a word has no translation yet', async () => {
    renderBrowse('?word=3000-zoo')
    expect(await screen.findByText('This word has no Thai translation yet.')).toBeInTheDocument()
  })

  it('shows study progress for both directions', async () => {
    const at = new Date(2026, 2, 10, 9, 0).getTime()
    const fresh = newStoredCard('3000-cat', 'en-th', at)
    const result = rate(fresh, Rating.Good, at, schedulerConfig({ desiredRetention: 0.9 }, false))
    await reviewRepo.saveReview(result.card, result.log)
    renderBrowse('?word=3000-cat')
    const enTh = await screen.findByRole('region', { name: 'English → Thai' })
    expect(enTh).toHaveTextContent('StateLearning')
    expect(enTh).toHaveTextContent('Times reviewed1')
    expect(enTh).toHaveTextContent('Lapses0')
    expect(enTh).toHaveTextContent('Review history1')
    expect(enTh).toHaveTextContent('10 Mar 2026')
    const thEn = screen.getByRole('region', { name: 'Thai → English' })
    expect(thEn).toHaveTextContent('StateNot started')
    expect(thEn).toHaveTextContent('Due—')
    expect(await cardRepo.getAllCards()).toHaveLength(1) // looking creates no card
  })
})
