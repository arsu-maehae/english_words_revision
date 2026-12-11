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
  ])('%s is a placeholder naming the phase that builds it', async (path, title, phase) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`Coming in ${phase}`))).toBeInTheDocument()
  })

  it('the settings placeholder says translations are AI-assisted and being reviewed', async () => {
    renderAt('/settings')
    expect(await screen.findByText(/AI-assisted and are still being reviewed/)).toBeInTheDocument()
  })

  it('the review route opens the review screen for that deck', async () => {
    renderAt('/review/oxford-3000-a1')
    expect(await screen.findByRole('heading', { name: 'Oxford 3000 · A1' })).toBeInTheDocument()
    expect(screen.queryByText(/Coming in/)).not.toBeInTheDocument()
  })

  it('on the review screen the mobile tab bar steps aside, and keeps its other classes', async () => {
    renderAt('/review/oxford-3000-a1')
    await screen.findByRole('link', { name: 'Leave session' })
    const classes = screen.getByRole('navigation', { name: 'Main' }).classList
    expect(classes.contains('max-md:hidden')).toBe(true)
    expect(classes.contains('fixed')).toBe(true) // not glued to the previous class
  })

  it('elsewhere the tab bar is not hidden', async () => {
    renderAt('/')
    await screen.findByRole('heading', { name: 'Decks' })
    expect(
      screen.getByRole('navigation', { name: 'Main' }).classList.contains('max-md:hidden'),
    ).toBe(false)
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
    expect(await screen.findByRole('link', { name: 'Leave session' })).toBeInTheDocument()
  })

  it('shows a not-found page for unknown routes', async () => {
    renderAt('/nope')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
