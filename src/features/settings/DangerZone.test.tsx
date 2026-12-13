import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { settingsRepo } from '../../db/index.ts'
import { linkDevice, resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import DangerZone from './DangerZone.tsx'

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
})

async function openDialog(action: string) {
  const user = userEvent.setup()
  render(
    <I18nProvider>
      <DangerZone />
    </I18nProvider>,
  )
  await user.click(screen.getByRole('button', { name: action }))
  return screen.findByRole('dialog')
}

const WARNING = 'data stored in your account'

describe.each(['Reset study progress', 'Delete all my data'])('%s', (action) => {
  it('says the account is affected while signed in', async () => {
    await linkDevice()
    expect(await openDialog(action)).toHaveTextContent(/stored in your account, on all your/)
  })

  it('says nothing about an account while signed out', async () => {
    await linkDevice(false)
    const dialog = await openDialog(action)
    expect(dialog).not.toHaveTextContent(WARNING)
    expect(dialog).not.toHaveTextContent('account')
  })
})
