import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App.tsx'
import { db } from './db/index.ts'
import { resetDatabase } from './db/test-utils.ts'
import { makeEntries, makeVocab } from './lib/vocab/testFixtures.ts'
import { createLoadedTranslations } from './lib/translations/validateTranslations.ts'
import { useTranslations } from './lib/translations/useTranslations.ts'
import { useVocab } from './lib/vocab/useVocab.ts'

vi.mock('./lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('./lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  await resetDatabase()
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: makeVocab(makeEntries('3000', 'A1', 2)),
    retry: vi.fn(),
  })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations({}),
    retry: vi.fn(),
  })
})

describe('App', () => {
  it('creates the settings row on first launch and shows Home', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Decks' })).toBeInTheDocument()
    expect(await db.settings.count()).toBe(1)
  })

  it('has the app name and the four navigation links', async () => {
    renderAt('/')
    await screen.findByRole('heading', { name: 'Decks' })
    expect(screen.getByRole('link', { name: 'Vocab SRS' })).toHaveAttribute('href', '/')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      ['Home', '/'],
      ['Browse', '/browse'],
      ['Stats', '/stats'],
      ['Settings', '/settings'],
    ])
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['/browse', 'Browse', 'Phase 5'],
    ['/stats', 'Stats', 'Phase 6'],
    ['/settings', 'Settings', 'Phase 6'],
    ['/review/oxford-3000-a1', 'Review', 'Phase 4'],
  ])('%s is a placeholder naming the phase that builds it', async (path, title, phase) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`Coming in ${phase}`))).toBeInTheDocument()
  })

  it('the review placeholder shows which deck was requested', async () => {
    renderAt('/review/oxford-3000-a1')
    expect(await screen.findByText('oxford-3000-a1')).toBeInTheDocument()
  })

  it('navigates between pages with the nav links', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await screen.findByRole('heading', { name: 'Decks' })
    await user.click(screen.getByRole('link', { name: 'Stats' }))
    expect(await screen.findByRole('heading', { name: 'Stats' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Home' }))
    expect(await screen.findByRole('heading', { name: 'Decks' })).toBeInTheDocument()
  })

  it('Study on Home opens the review route for that deck', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await user.click(await screen.findByRole('link', { name: 'Study Oxford 3000 · A1' }))
    expect(await screen.findByText('oxford-3000-a1')).toBeInTheDocument()
  })

  it('shows a not-found page for unknown routes', async () => {
    renderAt('/nope')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
