/**
 * The app on a device whose database holds progress for words it does not have:
 * it synced, or restored a backup, from a device with an optional data pack
 * that this one lacks. Nothing may crash, nothing may show an error, and the
 * words it does have must look exactly as they would without those rows.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Rating } from 'ts-fsrs'
import {
  cardRepo,
  db,
  deckRepo,
  ignoredRepo,
  reviewRepo,
  settingsRepo,
  wordEditRepo,
} from '../db/index.ts'
import { exportBackup, restoreBackup, schemaVersion } from '../db/backupRepo.ts'
import { resetDatabase } from '../db/test-utils.ts'
import { I18nProvider } from '../i18n/index.ts'
import { parseBackup } from '../lib/backup/validateBackup.ts'
import { newStoredCard, rate, schedulerConfig } from '../lib/scheduler/scheduler.ts'
import { useTranslations } from '../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../lib/translations/validateTranslations.ts'
import { makeEntries, makeVocab } from '../lib/vocab/testFixtures.ts'
import { useVocab } from '../lib/vocab/useVocab.ts'
import { TestRouter } from '../test-router.tsx'
import BrowsePage from './browse/BrowsePage.tsx'
import HomePage from './decks/HomePage.tsx'
import ReviewPage from './review/ReviewPage.tsx'
import StatsPage from './stats/StatsPage.tsx'

vi.mock('../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const CONFIG = schedulerConfig({ desiredRetention: 0.9 }, false)
const THREE_DAYS = 3 * 86_400_000

// The vocabulary this device has: three Oxford words, all translated.
const ENTRIES = makeEntries('3000', 'A1', 3)
const THAI = Object.fromEntries(ENTRIES.map((entry) => [entry.id, { thai: 'ก', verified: false }]))
// Words of a pack this device does not have.
const GONE = ['extra-0001', 'extra-0002']

/** Study a word at `at`, writing the card and the log the way the app does. */
async function study(wordId: string, at: number) {
  const result = rate(newStoredCard(wordId, 'en-th', at), Rating.Good, at, CONFIG)
  await reviewRepo.saveReview(result.card, result.log)
}

/** Progress as it arrives from the device that has the pack. */
async function seedUnknown() {
  const long = Date.now() - THREE_DAYS
  for (const id of GONE) await study(id, long) // cards that are long due
  await study(GONE[0] ?? '', Date.now() - 5_000) // and a review today
  await wordEditRepo.put({ wordId: GONE[0] ?? '', thai: 'แก้', updatedAt: Date.now() })
  await ignoredRepo.ignore([GONE[1] ?? ''])
  return deckRepo.createDeck({ name: 'Mixed', wordIds: [ENTRIES[0]?.id ?? '', ...GONE] })
}

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: makeVocab(ENTRIES),
    retry: vi.fn(),
  })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations(THAI),
    retry: vi.fn(),
  })
})

const inApp = (ui: React.ReactElement, path = '/') =>
  render(
    <I18nProvider>
      <TestRouter initialEntries={[path]}>{ui}</TestRouter>
    </I18nProvider>,
  )

describe('Home', () => {
  const todayFigures = async () => {
    const section = await screen.findByRole('region', { name: 'Today' })
    const figures: Record<string, string> = {}
    for (const term of within(section).getAllByRole('term')) {
      figures[term.textContent] = term.nextElementSibling?.textContent ?? ''
    }
    return figures
  }

  it('shows the same decks and numbers with or without the rows, and no error', async () => {
    await study(ENTRIES[0]?.id ?? '', Date.now() - THREE_DAYS)
    const view = inApp(<HomePage />)
    const before = {
      figures: await todayFigures(),
      decks: (await screen.findAllByRole('heading', { level: 3 })).map(
        (h) => h.closest('li')?.textContent,
      ),
    }
    view.unmount()

    const mixed = await seedUnknown()
    inApp(<HomePage />)
    const after = {
      figures: await todayFigures(),
      decks: (await screen.findAllByRole('heading', { level: 3 })).map(
        (h) => h.closest('li')?.textContent,
      ),
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // The custom deck comes first; the Oxford decks are exactly as before.
    expect(after.decks[0]).toContain('Mixed')
    expect(after.decks.slice(1)).toEqual(before.decks)
    // Reviews due and the deck rows say nothing of the three cards nobody here can study.
    expect(after.figures['Reviews due']).toBe(before.figures['Reviews due'])
    expect(after.figures['Reviews due']).toBe('1')
    // What was studied today is history, and counts.
    expect(after.figures['Studied today']).toBe('1')
    expect(mixed.wordIds).toHaveLength(3)
  })

  it('counts a custom deck by the words of it that exist', async () => {
    await seedUnknown()
    inApp(<HomePage />)
    const heading = await screen.findByRole('heading', { name: 'Mixed' })
    expect(heading.closest('li')).toHaveTextContent('1')
  })
})

describe('Stats', () => {
  it('shows the history of words it does not have, and only the current state of its own', async () => {
    await seedUnknown()
    inApp(<StatsPage />, '/stats')
    const today = await screen.findByRole('region', { name: 'Today' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(
      within(today).getByText('Cards studied', { selector: 'dt' }).nextElementSibling,
    ).toHaveTextContent('1')
    const states = await screen.findByRole('region', { name: 'Cards by state' })
    const figure = (label: string) =>
      within(states).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent
    // Three own words, none started: the two started cards are not among them.
    expect(figure('New')).toBe('3')
    expect(figure('Young')).toBe('0')
    expect(figure('Mature')).toBe('0')
  })
})

describe('Browse', () => {
  it('lists only its own words, whatever the database holds', async () => {
    await seedUnknown()
    inApp(<BrowsePage />, '/browse')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('3 words')
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignores a link to the list of a pack that is not there, and shows no word for its deck', async () => {
    const mixed = await seedUnknown()
    const cases: [string, string][] = [
      ['?list=extra', '3 words'], // not a list this device has: as if there were no filter
      ['?deck=extra-c1', '0 words'], // a deck it has not: nothing to show, as for a deleted deck
      [`?deck=${mixed.id}`, '1 word'], // a mixed deck: the words of it that exist
    ]
    for (const [search, expected] of cases) {
      const view = inApp(<BrowsePage />, `/browse${search}`)
      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent(expected)
      })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      view.unmount()
    }
  })
})

describe('Review', () => {
  const renderReview = (deckId: string) =>
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={[`/review/${deckId}`]}>
          <Routes>
            <Route path="review/:deckId" element={<ReviewPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>,
    )

  it('studies the words of a mixed deck that it has, and never serves the others', async () => {
    const mixed = await seedUnknown()
    renderReview(mixed.id)
    expect(await screen.findByRole('button', { name: /^Show answer/ })).toBeInTheDocument()
    expect(document.querySelector('p[lang="en"]')?.textContent).toBe(ENTRIES[0]?.word)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says "deck not found" for the deck of a pack that is not there', async () => {
    await seedUnknown()
    renderReview('extra-c1')
    expect(await screen.findByText('Deck not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /home/i })).toBeInTheDocument()
  })
})

describe('data kept for words it does not have', () => {
  it('keeps an edit for a word with no shipped translation', async () => {
    await seedUnknown()
    await wordEditRepo.removeRedundant(() => undefined)
    expect((await db.wordEdits.toArray()).map((edit) => edit.wordId)).toEqual(['extra-0001'])
  })

  it('takes them through a backup and back, unchanged', async () => {
    await seedUnknown()
    const dump = async () => {
      const out: Record<string, unknown[]> = {}
      for (const table of db.tables) out[table.name] = await table.toArray()
      return out
    }
    const text = JSON.stringify(await exportBackup(Date.now()))
    const parsed = parseBackup(text, schemaVersion())
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.problem))
    expect(parsed.backup.data.cards.map((card) => card.wordId).sort()).toEqual(GONE)
    const before = await dump()
    await resetDatabase()
    expect(await restoreBackup(parsed.backup)).toBe('replaced')
    const after = await dump()
    for (const name of ['cards', 'reviewLogs', 'customDecks', 'wordEdits', 'ignoredWords']) {
      expect(after[name]).toEqual(before[name])
    }
    expect(await cardRepo.getCard(GONE[0] ?? '', 'en-th')).toBeDefined()
  })
})
