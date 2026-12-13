import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AccountSync from '../../components/AccountSync.tsx'
import SyncStatusIcon from '../../components/SyncStatusIcon.tsx'
import * as deckRepo from '../../db/deckRepo.ts'
import { db, settingsRepo } from '../../db/index.ts'
import * as ignoredRepo from '../../db/ignoredRepo.ts'
import { getSyncState } from '../../db/syncStateRepo.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { accountStore, loadAccount, setRemoteForTests } from '../../lib/auth/account.ts'
import { savePendingCode } from '../../lib/auth/pendingCode.ts'
import { createTestRemote, type TestRemote } from '../../lib/auth/testRemote.ts'
import { downloadJson } from '../../lib/download.ts'
import { TestRouter } from '../../test-router.tsx'
import AccountSection from './AccountSection.tsx'

vi.mock('../../lib/download.ts', () => ({ downloadJson: vi.fn() }))

const A = 'a@example.com'
const B = 'b@example.com'
let remote: TestRemote

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  localStorage.clear()
  vi.mocked(downloadJson).mockClear()
  remote = createTestRemote()
  await setRemoteForTests(remote.load)
})
afterEach(async () => {
  await setRemoteForTests(null)
})

const page = () =>
  render(
    <I18nProvider>
      <TestRouter initialEntries={['/settings']}>
        <SyncStatusIcon />
        <AccountSection />
      </TestRouter>
    </I18nProvider>,
  )

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const emailField = () => screen.getByRole('textbox', { name: 'Email' })
const codeField = () => screen.findByRole('textbox', { name: 'Code from the email' })
const dialog = () => screen.findByRole('dialog')

/** Sign in through the form, up to whatever comes after Verify. */
async function signInWith(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.clear(emailField())
  await user.type(emailField(), email)
  await user.click(button('Send code'))
  await user.type(await codeField(), remote.auth.codeFor(email) ?? '')
  await user.click(button('Verify'))
}
const synced = () => screen.findByText(/^Synced · /)

describe('without a backend', () => {
  it('shows nothing at all', async () => {
    await setRemoteForTests(null)
    const { container } = page()
    await waitFor(() => {
      expect(container).toBeEmptyDOMElement()
    })
  })
})

describe('signing in', () => {
  it('explains itself and offers only the email code', () => {
    page()
    expect(screen.getByText(/Your progress is already saved on this device/)).toBeInTheDocument()
    expect(screen.getByText(/linked to your email address/)).toBeInTheDocument()
    expect(button('Send code')).toBeDisabled()
    expect(screen.queryByText(/google|apple|github/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Sync:/ })).not.toBeInTheDocument()
  })

  it('goes from address to code to synced', async () => {
    const user = userEvent.setup()
    page()
    await user.type(emailField(), `  ${A} `)
    await user.click(button('Send code'))
    expect(await screen.findByText(`We emailed a code to ${A}.`)).toBeInTheDocument()
    expect(button('Verify')).toBeDisabled()
    await user.type(await codeField(), remote.auth.codeFor(A) ?? '')
    await user.click(button('Verify'))
    expect(await screen.findByText(`Signed in as ${A}`)).toBeInTheDocument()
    expect(await synced()).toBeInTheDocument()
    expect(screen.getByText('Changes waiting to sync: 0')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync: up to date' })).toHaveAttribute(
      'href',
      '/settings#account',
    )
  })

  it('takes digits of any length and ignores spaces', async () => {
    const user = userEvent.setup()
    page()
    await user.type(emailField(), A)
    await user.click(button('Send code'))
    const input = await codeField()
    expect(input).not.toHaveAttribute('maxlength')
    await user.type(input, ' 123 456-7890 ')
    expect(input).toHaveValue('1234567890')
    expect(button('Verify')).toBeEnabled()
    await user.clear(input)
    await user.type(input, '1')
    // Any non-empty code is for the server to judge.
    expect(button('Verify')).toBeEnabled()
  })

  it('says when a code is wrong, and lets it be typed again', async () => {
    const user = userEvent.setup()
    page()
    await user.type(emailField(), A)
    await user.click(button('Send code'))
    await user.type(await codeField(), '000000')
    await user.click(button('Verify'))
    expect(await screen.findByRole('alert')).toHaveTextContent('wrong or has expired')
    expect(accountStore.get().signedIn).toBe(false)
    await user.clear(await codeField())
    await user.type(await codeField(), remote.auth.codeFor(A) ?? '')
    await user.click(button('Verify'))
    expect(await screen.findByText(`Signed in as ${A}`)).toBeInTheDocument()
  })

  it('waits a minute before another code', async () => {
    const user = userEvent.setup()
    page()
    await user.type(emailField(), A)
    await user.click(button('Send code'))
    expect(
      await screen.findByRole('button', { name: /Send a new code in (60|59) s/ }),
    ).toBeDisabled()
  })

  it('offers another code once the minute is over', async () => {
    savePendingCode({ email: A, sentAt: Date.now() - 59_000 })
    page()
    expect(button(/Send a new code in \d s/)).toBeDisabled()
    expect(
      await screen.findByRole('button', { name: 'Send a new code' }, { timeout: 4000 }),
    ).toBeEnabled()
  })

  it('still asks for the code after the app was reloaded', async () => {
    savePendingCode({ email: A, sentAt: Date.now() })
    page()
    expect(await codeField()).toBeInTheDocument()
    await userEvent.setup().click(button('Use a different email'))
    expect(emailField()).toHaveValue(A)
  })

  it.each([
    ['invalid-email', 'Enter a valid email address.'],
    ['rate-limit', 'Too many requests.'],
    ['signup-disabled', 'New accounts can’t be created'],
    ['network', 'No connection.'],
    ['unknown', 'Something went wrong.'],
  ] as const)('explains %s', async (kind, message) => {
    const user = userEvent.setup()
    page()
    remote.auth.failNext = kind
    await user.type(emailField(), A)
    await user.click(button('Send code'))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(emailField()).toBeInTheDocument()
  })

  it('says it in Thai too', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    const user = userEvent.setup()
    page()
    remote.auth.failNext = 'rate-limit'
    await user.type(await screen.findByRole('textbox', { name: 'อีเมล' }), A)
    await user.click(button('ส่งรหัส'))
    expect(await screen.findByRole('alert')).toHaveTextContent('ขอบ่อยเกินไป')
  })

  it('says there is no connection when the library cannot be fetched', async () => {
    remote.loadFails = true
    const user = userEvent.setup()
    page()
    await user.type(emailField(), A)
    await user.click(button('Send code'))
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection.')
  })

  it('asks before combining, and stays signed out if refused', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    const user = userEvent.setup()
    page()
    await signInWith(user, A)
    const box = await dialog()
    expect(box).toHaveTextContent(
      'Your progress on this device will be combined with your account.',
    )
    await user.click(within(box).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(emailField()).toBeInTheDocument()
    expect(accountStore.get().signedIn).toBe(false)
  })

  it('combines when agreed', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    const user = userEvent.setup()
    page()
    await signInWith(user, A)
    await user.click(within(await dialog()).getByRole('button', { name: 'Combine and sync' }))
    expect(await synced()).toBeInTheDocument()
    expect(remote.server.records(remote.idOf(A))).not.toEqual([])
  })
})

describe('signed in', () => {
  let user: ReturnType<typeof userEvent.setup>

  beforeEach(async () => {
    user = userEvent.setup()
    page()
    await signInWith(user, A)
    await synced()
  })

  const client = () => remote.client(remote.idOf(A))

  it('shows offline, then catches up when asked', async () => {
    client().offline = true
    await ignoredRepo.ignore(['3000-cat'])
    await user.click(button('Sync now'))
    expect(await screen.findByText('Offline, will sync later')).toBeInTheDocument()
    expect(screen.getByText('Changes waiting to sync: 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync: Offline, will sync later' })).toBeInTheDocument()
    client().offline = false
    await user.click(button('Sync now'))
    expect(await synced()).toBeInTheDocument()
    expect(screen.getByText('Changes waiting to sync: 0')).toBeInTheDocument()
  })

  it('offers to retry after an error', async () => {
    const failing = vi.spyOn(client(), 'pull').mockRejectedValue(new Error('boom'))
    await user.click(button('Sync now'))
    expect(await screen.findByText('Sync failed')).toBeInTheDocument()
    failing.mockRestore()
    await user.click(button('Try again'))
    expect(await synced()).toBeInTheDocument()
  })

  it('asks for a new sign-in when the session expires, keeping the email', async () => {
    remote.auth.expire()
    expect(await screen.findByText('Session expired, sign in again')).toBeInTheDocument()
    expect(screen.getByText(/Nothing was lost/)).toBeInTheDocument()
    expect(emailField()).toHaveValue(A)
    expect(button('Sync now')).toBeDisabled()
    expect(button('Delete my cloud data')).toBeDisabled()
    expect(button('Sign out')).toBeEnabled()
    expect(
      screen.getByRole('link', { name: 'Sync: Session expired, sign in again' }),
    ).toHaveAttribute('data-status', 'expired')
    await user.click(button('Send code'))
    await user.type(await codeField(), remote.auth.codeFor(A) ?? '')
    await user.click(button('Verify'))
    expect(await synced()).toBeInTheDocument()
  })

  it('signs out and keeps the data by default', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    await user.click(button('Sign out'))
    const box = await dialog()
    expect(within(box).getByRole('checkbox')).not.toBeChecked()
    await user.click(within(box).getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('button', { name: 'Send code' })).toBeInTheDocument()
    expect(await db.customDecks.count()).toBe(1)
    expect(screen.queryByRole('link', { name: /^Sync:/ })).not.toBeInTheDocument()
  })

  it('removes the data when asked to, warning about what has not synced', async () => {
    client().offline = true
    await deckRepo.createDeck({ name: 'Mine' })
    await user.click(button('Sign out'))
    const box = await dialog()
    expect(box).toHaveTextContent('Your study data stays on this device.')
    await user.click(within(box).getByRole('checkbox'))
    expect(box).not.toHaveTextContent('stays on this device')
    expect(box).toHaveTextContent('removed from this device only')
    expect(box).toHaveTextContent('Download a backup first')
    expect(box).toHaveTextContent('would be lost: 1')
    await user.click(within(box).getByRole('button', { name: 'Download backup' }))
    await waitFor(() => {
      expect(downloadJson).toHaveBeenCalled()
    })
    await user.click(within(box).getByRole('button', { name: 'Sign out' }))
    await screen.findByRole('button', { name: 'Send code' })
    await waitFor(async () => {
      expect(await db.customDecks.count()).toBe(0)
    })
  })

  it('deletes the cloud data only after DELETE is typed', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    await user.click(button('Sync now'))
    await synced()
    await user.click(button('Delete my cloud data'))
    const box = await dialog()
    expect(box).toHaveTextContent('Your login account (your email address) still exists.')
    expect(within(box).getByRole('link', { name: 'How to have it removed' })).toHaveAttribute(
      'href',
      expect.stringContaining('docs/sync.md#removing-a-login-account'),
    )
    const confirm = within(box).getByRole('button', { name: 'Delete my cloud data' })
    await user.type(within(box).getByRole('textbox'), 'delete')
    expect(confirm).toBeDisabled()
    await user.clear(within(box).getByRole('textbox'))
    await user.type(within(box).getByRole('textbox'), 'DELETE')
    await user.click(confirm)
    expect(await screen.findByText('Cloud data deleted. You are signed out.')).toBeInTheDocument()
    expect(remote.server.records(remote.idOf(A))).toEqual([])
    expect(await db.customDecks.count()).toBe(1)
  })

  it('says when the cloud data could not be deleted', async () => {
    client().offline = true
    await user.click(button('Delete my cloud data'))
    const box = await dialog()
    await user.type(within(box).getByRole('textbox'), 'DELETE')
    await user.click(within(box).getByRole('button', { name: 'Delete my cloud data' }))
    expect(await screen.findByText(/Couldn’t delete the cloud data/)).toBeInTheDocument()
    expect((await getSyncState()).signedIn).toBe(true)
  })

  it('warns about a clock that is far off, and only then', async () => {
    client().clockSkew = 60_000
    await user.click(button('Sync now'))
    await synced()
    expect(screen.queryByText(/clock is off/)).not.toBeInTheDocument()
    client().clockSkew = -10 * 60_000
    await user.click(button('Sync now'))
    expect(await screen.findByRole('alert')).toHaveTextContent('clock is off by 10 minutes')
  })
})

describe('another account’s data on the device', () => {
  it('is not mixed: a backup first, then clearing, or staying signed out', async () => {
    const user = userEvent.setup()
    await deckRepo.createDeck({ name: 'A’s deck' })
    page()
    const controller = await loadAccount()
    await controller.sendCode(A)
    await controller.verifyCode(A, remote.auth.codeFor(A) ?? '')
    await controller.confirmMerge()
    await synced()
    await controller.signOut({ removeData: false })
    await screen.findByRole('button', { name: 'Send code' })

    await signInWith(user, B)
    let box = await dialog()
    expect(box).toHaveTextContent('This device has another account’s data')
    expect(box).not.toHaveTextContent(A)
    await user.click(within(box).getByRole('button', { name: 'Stay signed out' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await db.customDecks.count()).toBe(1)

    await signInWith(user, B)
    box = await dialog()
    const replace = within(box).getByRole('button', { name: 'Clear this device and sign in' })
    expect(replace).toBeDisabled()
    await user.click(within(box).getByRole('button', { name: 'Download backup' }))
    await waitFor(() => {
      expect(replace).toBeEnabled()
    })
    expect(downloadJson).toHaveBeenCalledTimes(1)
    await user.click(replace)
    expect(await screen.findByText(`Signed in as ${B}`)).toBeInTheDocument()
    await synced()
    expect(await db.customDecks.count()).toBe(0)
  })
})

describe('the header icon', () => {
  it.each([
    ['idle', 'Sync: Not synced yet'],
    ['syncing', 'Sync: Syncing…'],
    ['synced', 'Sync: up to date'],
    ['offline', 'Sync: Offline, will sync later'],
    ['expired', 'Sync: Session expired, sign in again'],
    ['error', 'Sync: Sync failed'],
  ] as const)('names the state %s, and never moves', (status, name) => {
    accountStore.set({ signedIn: true, status })
    render(
      <I18nProvider>
        <TestRouter initialEntries={['/']}>
          <SyncStatusIcon />
        </TestRouter>
      </I18nProvider>,
    )
    const link = screen.getByRole('link', { name })
    expect(link.outerHTML).not.toContain('animate')
  })
})

describe('on app start', () => {
  it('fetches nothing for a signed-out device, and connects a signed-in one', async () => {
    const load = vi.fn(remote.load)
    await setRemoteForTests(load)
    const first = render(<AccountSync />)
    await new Promise((done) => setTimeout(done, 100))
    expect(load).not.toHaveBeenCalled()
    first.unmount()

    await db.syncState.put({ key: 'sync', signedIn: true, accountId: remote.idOf(A), email: A })
    render(<AccountSync />)
    await waitFor(() => {
      expect(load).toHaveBeenCalled()
    })
  })
})
