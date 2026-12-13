/**
 * Without the Supabase settings the app is what it was before sync existed: it
 * calls no server and never loads the Supabase library.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.tsx'
import { db } from './db/index.ts'
import { resetDatabase } from './db/test-utils.ts'
import { syncConfig } from './lib/sync/config.ts'
import { loadSync } from './lib/sync/loadSync.ts'
import { useTranslations } from './lib/translations/useTranslations.ts'
import { createLoadedTranslations } from './lib/translations/validateTranslations.ts'
import { makeEntries, makeVocab } from './lib/vocab/testFixtures.ts'
import { useVocab } from './lib/vocab/useVocab.ts'
import { TestRouter } from './test-router.tsx'

const supabase = vi.hoisted(() => ({ loaded: false }))
vi.mock('@supabase/supabase-js', () => {
  supabase.loaded = true
  return {}
})
// The vocabulary files are the app's own; their loading is tested elsewhere.
vi.mock('./lib/translations/loadTranslations.ts', () => ({
  loadTranslations: () => new Promise(() => undefined),
  onTranslationsLoaded: () => () => undefined,
  peekTranslations: () => undefined,
}))
vi.mock('./lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('./lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const network = vi.fn()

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
  network.mockReset()
  vi.stubGlobal('fetch', network)
  for (const name of ['XMLHttpRequest', 'WebSocket', 'EventSource']) {
    vi.stubGlobal(
      name,
      vi.fn(() => {
        network(name)
      }),
    )
  }
  Object.defineProperty(navigator, 'sendBeacon', { value: network, configurable: true })
})

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'sendBeacon')
})

it('is not configured in tests, whatever the developer has in .env.local', () => {
  expect(syncConfig()).toBeNull()
  expect(loadSync()).toBeNull()
})

it('uses the app without a single request, and without loading Supabase', async () => {
  const user = userEvent.setup()
  render(
    <TestRouter initialEntries={['/']}>
      <App />
    </TestRouter>,
  )
  await screen.findByRole('heading', { name: 'Decks' })

  // Settings, where signing in will live, and a write that would be synced.
  await user.click(screen.getByRole('link', { name: 'Settings' }))
  await user.click(await screen.findByRole('button', { name: 'Reset study progress' }))
  await user.type(await screen.findByLabelText('Type RESET to confirm'), 'RESET')
  const dialog = screen.getByRole('dialog')
  expect(dialog).not.toHaveTextContent('account')
  await user.click(within(dialog).getByRole('button', { name: 'Reset study progress' }))
  await screen.findByText('Study progress reset.')

  await user.click(screen.getByRole('link', { name: 'Stats' }))
  await user.click(screen.getByRole('link', { name: 'Home' }))
  await screen.findByRole('heading', { name: 'Decks' })

  expect(screen.queryByText(/sign in|log in/i)).not.toBeInTheDocument()
  await waitFor(async () => {
    expect(await db.outbox.count()).toBe(0)
  })
  expect(await db.syncState.count()).toBe(0)
  expect(network.mock.calls).toEqual([])
  expect(supabase.loaded).toBe(false)
})
