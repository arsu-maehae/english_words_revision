import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, reviewLogRepo, settingsRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import WelcomeCard from './WelcomeCard.tsx'

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
})

/** Feeds the component from the database, as Home does. */
function LiveCard() {
  const reviews = useLiveQuery(() => reviewLogRepo.count(), [])
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  return reviews === undefined || !settings ? null : (
    <WelcomeCard reviews={reviews} settings={settings} onDismiss={() => undefined} />
  )
}

const renderCard = () =>
  render(
    <I18nProvider>
      <LiveCard />
    </I18nProvider>,
  )
const card = () => screen.queryByRole('region', { name: 'Welcome' })
const settle = () => new Promise((resolve) => setTimeout(resolve, 100))

describe('the first-run welcome', () => {
  it('says what this is, where to start and to back up', async () => {
    renderCard()
    const welcome = await screen.findByRole('region', { name: 'Welcome' })
    expect(welcome).toHaveTextContent('flashcard app for English words with Thai meanings')
    expect(welcome).toHaveTextContent('Start with Oxford 3000 · A1.')
    expect(welcome).toHaveTextContent('back it up in Settings')
  })

  it('stays dismissed', async () => {
    const user = userEvent.setup()
    const view = renderCard()
    await user.click(await screen.findByRole('button', { name: 'Got it' }))
    await waitFor(() => {
      expect(card()).not.toBeInTheDocument()
    })
    expect((await settingsRepo.get()).welcomeDismissedAt).toBeDefined()
    view.unmount()
    renderCard()
    await settle()
    expect(card()).not.toBeInTheDocument()
  })

  it('is not shown to someone who has already studied', async () => {
    await db.reviewLogs.add({ cardId: 'x' } as never)
    renderCard()
    await settle()
    expect(card()).not.toBeInTheDocument()
  })

  it('is in Thai when the interface is', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    renderCard()
    expect(await screen.findByRole('region', { name: 'ยินดีต้อนรับ' })).toBeInTheDocument()
  })
})
