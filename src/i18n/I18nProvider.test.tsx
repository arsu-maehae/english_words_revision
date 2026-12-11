import { act, render, screen, waitFor } from '@testing-library/react'
import { settingsRepo } from '../db/index.ts'
import { db } from '../db/db.ts'
import { resetDatabase } from '../db/test-utils.ts'
import { I18nProvider, useT, useUiLanguage } from './index.ts'

function Probe() {
  const t = useT()
  return (
    <p>
      {useUiLanguage()}:{t('nav.home')}
    </p>
  )
}

beforeEach(resetDatabase)
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('first launch language', () => {
  it('is Thai when the browser language starts with "th"', async () => {
    vi.stubGlobal('navigator', { language: 'th-TH' })
    await settingsRepo.ensure()
    expect((await settingsRepo.get()).uiLanguage).toBe('th')
  })

  it('is English for any other browser language', async () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    await settingsRepo.ensure()
    expect((await settingsRepo.get()).uiLanguage).toBe('en')
  })

  it('never overrides a saved choice', async () => {
    vi.stubGlobal('navigator', { language: 'th-TH' })
    await db.settings.put({ key: 'app', uiLanguage: 'en' })
    await settingsRepo.ensure()
    expect((await settingsRepo.get()).uiLanguage).toBe('en')
  })
})

describe('I18nProvider', () => {
  it('uses the saved language and sets <html lang>', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    )
    expect(await screen.findByText(/^th:/)).toHaveTextContent('th:หน้าหลัก')
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('th')
    })
  })

  it('switches live when the setting changes', async () => {
    await settingsRepo.update({ uiLanguage: 'en' })
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    )
    expect(await screen.findByText('en:Home')).toBeInTheDocument()
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('en')
    })
    await act(() => settingsRepo.update({ uiLanguage: 'th' }))
    expect(await screen.findByText('th:หน้าหลัก')).toBeInTheDocument()
    await waitFor(() => {
      expect(document.documentElement.lang).toBe('th')
    })
  })

  it('without a provider, falls back to the browser language', () => {
    vi.stubGlobal('navigator', { language: 'th' })
    render(<Probe />)
    expect(screen.getByText('th:หน้าหลัก')).toBeInTheDocument()
  })
})
