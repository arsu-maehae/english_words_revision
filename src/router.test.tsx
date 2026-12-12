import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router-dom'
import { resetDatabase } from './db/test-utils.ts'
import { putBrowseUnderPanel } from './lib/browse/deepLink.ts'
import { useTranslations } from './lib/translations/useTranslations.ts'
import { createLoadedTranslations } from './lib/translations/validateTranslations.ts'
import { makeEntry, makeVocab } from './lib/vocab/testFixtures.ts'
import { useVocab } from './lib/vocab/useVocab.ts'
import { createAppRouter } from './router.tsx'

vi.mock('./lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('./lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

// The real router, not the memory one the other tests use. Pages load lazily.
vi.setConfig({ testTimeout: 30_000 })
const slow = { timeout: 10_000 }

beforeEach(async () => {
  await resetDatabase()
  window.location.hash = ''
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: makeVocab([makeEntry({ id: '3000-cat', word: 'cat' })]),
    retry: vi.fn(),
  })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations({ '3000-cat': { thai: 'แมว', verified: false } }),
    retry: vi.fn(),
  })
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function start(hash: string) {
  window.location.hash = hash
  const router = createAppRouter()
  await putBrowseUnderPanel(router)
  render(<RouterProvider router={router} />)
  return router
}

describe('hash routing', () => {
  it('keeps routes after "#", links included', async () => {
    const user = userEvent.setup()
    await start('')
    const nav = await screen.findByRole('navigation', { name: 'Main' }, slow)
    const stats = within(nav).getByRole('link', { name: 'Stats' })
    expect(stats).toHaveAttribute('href', '#/stats')
    await user.click(stats)
    expect(await screen.findByRole('heading', { name: 'No statistics yet' }, slow)).toBeVisible()
    expect(window.location.hash).toBe('#/stats')
    expect(window.location.pathname).toBe('/')
  })

  it('opens a deep link, and Back closes the panel after asking about edits', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const user = userEvent.setup()
    await start('#/browse?word=3000-cat')
    const dialog = await screen.findByRole('dialog', {}, slow)
    await user.click(within(dialog).getByRole('button', { name: 'Edit translation' }))
    await user.type(within(dialog).getByRole('textbox', { name: 'Thai meaning' }), 'ๆ')

    window.history.back()
    await waitFor(() => {
      expect(confirm).toHaveBeenCalledOnce()
    }, slow)
    await waitFor(() => {
      expect(window.location.hash).toBe('#/browse?word=3000-cat')
    }, slow)
    expect(screen.getByRole('textbox', { name: 'Thai meaning' })).toHaveValue('แมวๆ')

    window.history.back()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }, slow)
    expect(window.location.hash).toBe('#/browse')
  })
})
