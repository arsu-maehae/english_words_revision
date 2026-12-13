/** Restoring while signed in, and the privacy note: what an account adds to Settings. */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { accountStore, loadAccount, setRemoteForTests } from '../../lib/auth/account.ts'
import { createTestRemote, type TestRemote } from '../../lib/auth/testRemote.ts'
import { makeBackup } from '../../lib/backup/format.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { TestRouter } from '../../test-router.tsx'
import AboutSection from './AboutSection.tsx'
import BackupSection from './BackupSection.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))
vi.mock('../../lib/download.ts', () => ({ downloadJson: vi.fn() }))

const A = 'a@example.com'
let remote: TestRemote

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  localStorage.clear()
  vi.mocked(useVocab).mockReturnValue({ status: 'ready', data: makeVocab([]), retry: vi.fn() })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations({}),
    retry: vi.fn(),
  })
  remote = createTestRemote()
  await setRemoteForTests(remote.load)
})
afterEach(async () => {
  await setRemoteForTests(null)
})

const show = () =>
  render(
    <I18nProvider>
      <TestRouter initialEntries={['/settings']}>
        <BackupSection lastBackupAt={undefined} />
        <AboutSection />
      </TestRouter>
    </I18nProvider>,
  )

async function signedIn() {
  const controller = await loadAccount()
  await controller.sendCode(A)
  await controller.verifyCode(A, remote.auth.codeFor(A) ?? '')
  await vi.waitFor(() => {
    expect(accountStore.get().status).toBe('synced')
  })
}

const backup = () =>
  new File(
    [
      JSON.stringify(
        makeBackup(
          {
            cards: [],
            reviewLogs: [],
            customDecks: [],
            settings: [{ key: 'app' }],
            wordEdits: [],
            ignoredWords: [{ wordId: '3000-cat', ignoredAt: 1 }],
          },
          Date.now(),
          4,
        ),
      ),
    ],
    'backup.json',
    { type: 'application/json' },
  )

async function restore() {
  const user = userEvent.setup()
  await user.upload(screen.getByLabelText('Restore from backup…'), backup())
  await user.click(await screen.findByRole('button', { name: 'Merge with my data' }))
}

/** A deck another device has put in the account. */
const elsewhere = () => {
  remote.server.put(remote.idOf(A), {
    kind: 'customDeck',
    key: 'other-device',
    updatedAt: 5,
    deleted: false,
    data: { id: 'other-device', name: 'Other', description: '', wordIds: [], createdAt: 1 },
  })
}

it('syncs before it restores', async () => {
  await signedIn()
  show()
  elsewhere()
  await restore()
  expect(await screen.findByText('Backup merged.')).toBeInTheDocument()
  expect(await db.customDecks.count()).toBe(1)
  expect(await db.ignoredWords.count()).toBe(1)
})

it('still restores without a connection, and says what that means', async () => {
  await signedIn()
  show()
  remote.client(remote.idOf(A)).offline = true
  await restore()
  expect(await screen.findByText(/The sync before it did not work/)).toBeInTheDocument()
  expect(await db.ignoredWords.count()).toBe(1)
})

it('no longer says the data is only here once signed in', async () => {
  show()
  expect(screen.getByText(/stored only in this browser/)).toBeInTheDocument()
  await signedIn()
  expect(await screen.findByText(/synced to your account/)).toBeInTheDocument()
})

it('has a privacy note only where there are accounts', async () => {
  const view = show()
  expect(screen.getByText(/^Privacy:/)).toHaveTextContent('linked to your email address')
  view.unmount()
  await setRemoteForTests(null)
  show()
  expect(screen.queryByText(/^Privacy:/)).not.toBeInTheDocument()
})
