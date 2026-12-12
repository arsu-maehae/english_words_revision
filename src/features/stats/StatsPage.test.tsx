import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import { db, ignoredRepo, settingsRepo } from '../../db/index.ts'
import { toStoredReviewLog } from '../../db/mappers.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { newStoredCard } from '../../lib/scheduler/scheduler.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import { TestRouter } from '../../test-router.tsx'
import StatsPage from './StatsPage.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const WORDS = ['cat', 'dog', 'eel', 'fox'].map((word) =>
  makeEntry({ id: `3000-${word}`, word, list: '3000', level: 'A1' }),
)
// fox awaits translation.
const TRANSLATIONS = Object.fromEntries(
  WORDS.slice(0, 3).map((w) => [w.id, { thai: 'คำ', verified: false }]),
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

function renderStats() {
  return render(
    <I18nProvider>
      <TestRouter initialEntries={['/stats']}>
        <StatsPage />
      </TestRouter>
    </I18nProvider>,
  )
}

/** A log row as the app would write it, then patched. */
const log = (patch: Partial<ReviewLogEntry>) => {
  const at = new Date()
  const answer = fsrs().next(createEmptyCard(at), at, Rating.Good)
  return {
    ...toStoredReviewLog('3000-cat:en-th', answer.log),
    state: State.Review,
    ...patch,
  }
}

const region = async (name: string) => await screen.findByRole('region', { name })

/** A figure's value, by its label. */
const figure = (within_: HTMLElement, label: string) =>
  within(within_).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent

describe('StatsPage', () => {
  it('shows a friendly message and a way Home before the first review', async () => {
    renderStats()
    expect(await screen.findByRole('heading', { name: 'No statistics yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/')
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('shows every section, with today, the streak and card states', async () => {
    await db.reviewLogs.bulkAdd([
      log({ state: State.New, rating: Rating.Again, durationMs: 5000 }),
      log({ durationMs: 7000 }),
      log({ cardId: '3000-dog:en-th', rating: Rating.Easy }),
    ])
    await db.cards.bulkAdd([
      { ...newStoredCard('3000-cat', 'en-th', 0), state: State.Review, scheduled_days: 40 },
      { ...newStoredCard('3000-dog', 'en-th', 0), state: State.Review, scheduled_days: 3 },
      { ...newStoredCard('3000-eel', 'en-th', 0), state: State.Review, scheduled_days: 3 },
    ])
    await ignoredRepo.ignore(['3000-eel'])
    renderStats()

    const today = await region('Today')
    expect(figure(today, 'Cards studied')).toBe('2')
    expect(figure(today, 'Time studied')).toBe('12 s')
    expect(figure(today, 'New cards')).toBe('1')
    expect(figure(today, 'Again')).toBe('1')
    expect(figure(today, 'Easy')).toBe('1')
    expect(figure(await region('Streak'), 'Current streak')).toBe('1 day')

    // eel is ignored (out of the current numbers) and fox is untranslated.
    const states = await region('Cards by state')
    expect(figure(states, 'New')).toBe('0')
    expect(figure(states, 'Young')).toBe('1')
    expect(figure(states, 'Mature')).toBe('1')

    const decks = await region('Progress by deck')
    expect(decks).toHaveTextContent('1 mature · 2 seen · 2 words')
    expect(decks).toHaveTextContent('1 word awaiting translation')

    // History keeps the ignored word's reviews; the forecast does not.
    expect(await region('Reviews per day')).toHaveTextContent('3 reviews in the last 30 days')
    expect(await region('Activity calendar')).toHaveTextContent('3 reviews in the last 26 weeks')
    expect(await region('Forecast')).toHaveTextContent('2 reviews due in the next 30 days')
    expect(await region('True retention')).toHaveTextContent('2 of 20 answers needed')
  })

  it('shows retention once there are 20 answers, for 30 days and all time', async () => {
    const old = Date.now() - 300 * 86_400_000 // before the activity calendar starts
    await db.reviewLogs.bulkAdd([
      ...Array.from({ length: 20 }, (_, i) => log({ rating: i < 2 ? Rating.Again : Rating.Good })),
      ...Array.from({ length: 20 }, () => log({ rating: Rating.Again, reviewedAt: old })),
    ])
    renderStats()
    const retention = await region('True retention')
    expect(figure(retention, 'Last 30 days')).toBe('90%')
    expect(figure(retention, 'All time')).toBe('45%')
  })

  it('gives each chart a data table and reads bars with the arrow keys', async () => {
    const user = userEvent.setup()
    await db.reviewLogs.bulkAdd([log({}), log({ state: State.Learning })])
    renderStats()
    const reviews = await region('Reviews per day')
    const rows = within(within(reviews).getByRole('table')).getAllByRole('row')
    expect(rows).toHaveLength(31) // headings and 30 days
    expect(rows.at(-1)).toHaveTextContent(/011$/) // 0 new, 1 learning, 1 review

    within(reviews).getByRole('group', { name: 'Reviews per day' }).focus()
    await user.keyboard('{End}')
    const readout = within(reviews).getByText(/: 2 reviews \(New 0, Learning 1, Review 1\)/, {
      selector: 'p',
    })
    expect(readout).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(readout).toHaveTextContent('0 reviews')

    const calendar = await region('Activity calendar')
    within(calendar).getByRole('group', { name: 'Activity calendar' }).focus()
    await user.keyboard('{ArrowDown}')
    expect(within(calendar).getByText(/: 2 reviews$/, { selector: 'p' })).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(within(calendar).getByText(/: 0 reviews$/, { selector: 'p' })).toBeInTheDocument()
  })

  it('selects a bar or a day by clicking, and keeps it selected', async () => {
    const user = userEvent.setup()
    await db.reviewLogs.bulkAdd([log({}), log({})])
    const { container } = renderStats()
    const readout = async (title: string) => {
      const section = await region(title)
      const line = section.querySelector('[data-readout]')
      if (!line) throw new Error('no readout')
      return { section, line }
    }

    const bars = await readout('Reviews per day')
    expect(bars.line).toHaveTextContent('Tap a day, or use the arrow keys')
    const hit = bars.section.querySelector('rect[data-bar="29"]')
    if (!hit) throw new Error('no bar')
    await user.click(hit)
    expect(bars.line).toHaveTextContent(': 2 reviews')
    await user.unhover(within(bars.section).getByRole('group'))
    await user.tab() // focus moves away
    expect(bars.line).toHaveTextContent(': 2 reviews')

    const calendar = await readout('Activity calendar')
    const days = calendar.section.querySelectorAll('rect[data-hit]')
    const today = days[days.length - 1]
    if (!today) throw new Error('no day')
    await user.click(today)
    expect(calendar.line).toHaveTextContent(': 2 reviews')
    within(calendar.section).getByRole('group').focus()
    await user.keyboard('{Escape}')
    await user.unhover(today)
    await user.unhover(within(calendar.section).getByRole('group'))
    expect(calendar.line).toHaveTextContent('Tap a day')
    expect(container.querySelectorAll('[data-readout]')).toHaveLength(3)
  })

  it('shows New as a number, and compares only started cards', async () => {
    await db.reviewLogs.add(log({}))
    await db.cards.add({
      ...newStoredCard('3000-cat', 'en-th', 0),
      state: State.Review,
      scheduled_days: 40,
    })
    renderStats()
    const states = await region('Cards by state')
    expect(figure(states, 'New')).toBe('2')
    const widths = [...states.querySelectorAll('svg')].map((svg) =>
      svg.querySelector('rect:last-child')?.getAttribute('width'),
    )
    expect(widths).toEqual(['0%', '0%', '100%'])
  })

  it('is in Thai when the interface is', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    await db.reviewLogs.add(log({}))
    renderStats()
    expect(await region('อัตราการจำได้')).toHaveTextContent('ข้อมูลยังไม่พอ')
    expect(await region('สถิติเรียนต่อเนื่อง')).toHaveTextContent('1 วัน')
  })
})
