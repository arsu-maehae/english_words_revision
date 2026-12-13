import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, reviewLogRepo, settingsRepo } from '../../db/index.ts'
import { linkDevice, resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { makeBackup, type BackupData } from '../../lib/backup/format.ts'
import { downloadJson } from '../../lib/download.ts'
import { newStoredCard } from '../../lib/scheduler/scheduler.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { TestRouter } from '../../test-router.tsx'
import BackupReminder from '../decks/BackupReminder.tsx'
import BackupSection from './BackupSection.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/download.ts', () => ({ downloadJson: vi.fn() }))

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  vi.mocked(downloadJson).mockClear()
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: makeVocab([makeEntry({ id: '3000-cat', word: 'cat' })]),
    retry: vi.fn(),
  })
})

const empty: BackupData = {
  cards: [],
  reviewLogs: [],
  customDecks: [],
  settings: [],
  wordEdits: [],
  ignoredWords: [],
}
const file = (content: unknown, name = 'backup.json') =>
  new File([typeof content === 'string' ? content : JSON.stringify(content)], name, {
    type: 'application/json',
  })
const incoming = () =>
  makeBackup(
    {
      ...empty,
      cards: [newStoredCard('3000-cat', 'en-th', 0), newStoredCard('gone', 'en-th', 0)],
      settings: [{ key: 'app' }],
      ignoredWords: [{ wordId: '3000-cat', ignoredAt: 1 }],
    },
    Date.now(),
    3,
  )

function renderSection() {
  render(
    <I18nProvider>
      <TestRouter initialEntries={['/settings']}>
        <BackupSection lastBackupAt={undefined} />
      </TestRouter>
    </I18nProvider>,
  )
  return screen.getByLabelText('Restore from backup…')
}
const preview = () => screen.findByRole('group', { name: 'What the backup holds' })
const button = (name: string) => screen.getByRole('button', { name })

/** Feeds the reminder from the database, as Home does. */
function LiveReminder() {
  const reviews = useLiveQuery(() => reviewLogRepo.count(), [])
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  return reviews === undefined || !settings ? null : (
    <BackupReminder reviews={reviews} settings={settings} />
  )
}

describe('export', () => {
  it('downloads a dated file holding the data', async () => {
    const user = userEvent.setup()
    renderSection()
    expect(screen.getByText('No backup yet.')).toBeInTheDocument()
    await user.click(button('Export all data'))
    await waitFor(() => {
      expect(downloadJson).toHaveBeenCalledOnce()
    })
    const [name, data] = vi.mocked(downloadJson).mock.calls[0] ?? []
    expect(name).toMatch(/^vocab-srs-backup-\d{4}-\d{2}-\d{2}\.json$/)
    expect(data).toMatchObject({ format: 'vocab-srs-backup', version: 1, schemaVersion: 4 })
    expect((await settingsRepo.get()).lastBackupAt).toBeDefined()
  })
})

describe('restore', () => {
  it('previews, saves the current data first, then replaces it', async () => {
    await db.ignoredWords.add({ wordId: 'current', ignoredAt: 1 })
    const user = userEvent.setup()
    await user.upload(renderSection(), file(incoming()))

    const box = await preview()
    expect(box).toHaveTextContent('Cards: 2')
    expect(box).toHaveTextContent('Ignored words: 1')
    expect(box).toHaveTextContent('does not have: 1.')
    expect(within(box).getByRole('checkbox')).toBeChecked()
    expect(await db.cards.count()).toBe(0) // nothing yet

    await user.click(button('Replace my data'))
    expect(await screen.findByText('Backup restored.')).toBeInTheDocument()
    expect(await db.cards.count()).toBe(2)
    expect((await db.ignoredWords.toArray()).map((w) => w.wordId)).toEqual(['3000-cat'])
    // The file saved first holds what was there before.
    expect(vi.mocked(downloadJson).mock.calls[0]?.[1]).toMatchObject({
      data: { ignoredWords: [{ wordId: 'current', ignoredAt: 1 }] },
    })
  })

  it('can skip the safety copy, and can be cancelled', async () => {
    const user = userEvent.setup()
    const input = renderSection()
    await user.upload(input, file(incoming()))
    await preview()
    await user.click(button('Cancel'))
    expect(screen.queryByRole('group')).not.toBeInTheDocument()

    await user.upload(input, file(incoming())) // the same file again
    await preview()
    await user.click(screen.getByRole('checkbox'))
    await user.click(button('Replace my data'))
    await screen.findByText('Backup restored.')
    expect(downloadJson).not.toHaveBeenCalled()
  })

  it.each([
    ['a cut-off file', JSON.stringify(incoming()).slice(0, 80), 'not valid JSON'],
    ['another file', { hello: 'world' }, 'not a Vocab SRS backup'],
    ['a newer backup', { ...incoming(), version: 9 }, 'newer version of the app'],
    [
      'a broken table',
      { ...incoming(), data: { ...empty, cards: 'none' } },
      'damaged at data.cards',
    ],
  ])('refuses %s and changes nothing', async (_name, content, message) => {
    await db.ignoredWords.add({ wordId: 'current', ignoredAt: 1 })
    const user = userEvent.setup()
    await user.upload(renderSection(), file(content))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(alert).toHaveTextContent('Nothing was changed.')
    expect(screen.queryByRole('button', { name: 'Replace my data' })).not.toBeInTheDocument()
    expect(await db.ignoredWords.count()).toBe(1)
  })
})

describe('the reminder on Home', () => {
  const renderReminder = () =>
    render(
      <I18nProvider>
        <TestRouter initialEntries={['/']}>
          <LiveReminder />
        </TestRouter>
      </I18nProvider>,
    )
  const addReviews = (n: number) =>
    db.reviewLogs.bulkAdd(Array.from({ length: n }, () => ({ cardId: 'x' })) as never)
  const banner = () => screen.queryByRole('complementary', { name: 'Back up your progress' })
  const settle = () => new Promise((resolve) => setTimeout(resolve, 100))

  it('appears after 50 reviews with no backup, and links to it', async () => {
    await addReviews(50)
    renderReminder()
    expect(await screen.findByRole('complementary')).toHaveTextContent(
      'browser storage can be cleared',
    )
    expect(screen.getByRole('link', { name: 'Go to backup' })).toHaveAttribute(
      'href',
      '/settings#backup',
    )
  })

  it('is not there with 49 reviews, or just after a backup', async () => {
    await addReviews(49)
    renderReminder()
    await settle()
    expect(banner()).not.toBeInTheDocument()
    await addReviews(1)
    await screen.findByRole('complementary')
    await settingsRepo.update({ lastBackupAt: Date.now() })
    await waitFor(() => {
      expect(banner()).not.toBeInTheDocument()
    })
  })

  it('can be dismissed', async () => {
    await addReviews(60)
    const user = userEvent.setup()
    renderReminder()
    await user.click(await screen.findByRole('button', { name: 'Dismiss for a week' }))
    await waitFor(() => {
      expect(banner()).not.toBeInTheDocument()
    })
    expect((await settingsRepo.get()).backupReminderDismissedAt).toBeGreaterThan(Date.now() - 5000)
  })
})

describe('restore while signed in', () => {
  it('says that it merges with the account, and does', async () => {
    await db.ignoredWords.add({ wordId: 'current', ignoredAt: 1 })
    await linkDevice()
    const user = userEvent.setup()
    await user.upload(renderSection(), file(incoming()))

    const box = await preview()
    expect(box).toHaveTextContent('merged with your current data and your account')
    expect(box).not.toHaveTextContent('replaces all the data')
    await user.click(button('Merge with my data'))
    expect(await screen.findByText('Backup merged.')).toBeInTheDocument()
    expect((await db.ignoredWords.toArray()).map((w) => w.wordId).sort()).toEqual([
      '3000-cat',
      'current',
    ])
    expect(await db.cards.count()).toBe(2)
  })
})
