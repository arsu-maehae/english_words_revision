import { render, screen } from '@testing-library/react'
import { initDatabase } from '../db/index.ts'
import DatabaseGate from './DatabaseGate.tsx'

vi.mock('../db/index.ts', () => ({ initDatabase: vi.fn() }))

describe('DatabaseGate', () => {
  it('shows the app once the database is ready', async () => {
    vi.mocked(initDatabase).mockResolvedValue()
    render(
      <DatabaseGate>
        <p>the app</p>
      </DatabaseGate>,
    )
    expect(screen.queryByText('the app')).not.toBeInTheDocument()
    expect(await screen.findByText('the app')).toBeInTheDocument()
  })

  it('shows a friendly full-page message, not a crash, when IndexedDB is unavailable', async () => {
    vi.mocked(initDatabase).mockRejectedValue(new Error('IndexedDB API missing'))
    render(
      <DatabaseGate>
        <p>the app</p>
      </DatabaseGate>,
    )
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Can’t save your progress here')
    expect(alert).toHaveTextContent('private-browsing')
    expect(alert).toHaveTextContent('IndexedDB API missing')
    expect(screen.queryByText('the app')).not.toBeInTheDocument()
  })
  it('shows the error in Thai when the browser language is Thai', async () => {
    vi.stubGlobal('navigator', { language: 'th-TH' })
    vi.mocked(initDatabase).mockRejectedValue(new Error('nope'))
    render(
      <DatabaseGate>
        <p>the app</p>
      </DatabaseGate>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('บันทึกความคืบหน้าที่นี่ไม่ได้')
    expect(document.documentElement.lang).toBe('th')
    vi.unstubAllGlobals()
  })
})
