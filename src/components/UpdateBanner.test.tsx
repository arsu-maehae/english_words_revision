import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRegisterSW } from 'virtual:pwa-register/react'
import UpdateBanner from './UpdateBanner.tsx'

vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: vi.fn() }))

const update = vi.fn(() => Promise.resolve())
/** What the service worker library calls when the new version takes over. */
let takeOver: () => void

function serviceWorker(waiting: boolean) {
  vi.mocked(useRegisterSW).mockImplementation((options) => {
    takeOver = () => options?.onNeedReload?.()
    return {
      needRefresh: [waiting, vi.fn()],
      offlineReady: [false, vi.fn()],
      updateServiceWorker: update,
    }
  })
}

beforeEach(() => {
  update.mockClear()
})

describe('UpdateBanner', () => {
  it('is silent while there is nothing new', () => {
    serviceWorker(false)
    render(<UpdateBanner quiet={false} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers the new version, and reloads once it is asked for', async () => {
    serviceWorker(true)
    const reload = vi.fn()
    const user = userEvent.setup()
    render(<UpdateBanner quiet={false} reload={reload} />)
    expect(screen.getByRole('status')).toHaveTextContent('New version available')
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(update).toHaveBeenCalledOnce()
    expect(reload).not.toHaveBeenCalled()
    act(takeOver)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('never reloads by itself when another tab switched versions', async () => {
    serviceWorker(false)
    const reload = vi.fn()
    const user = userEvent.setup()
    render(<UpdateBanner quiet={false} reload={reload} />)
    act(takeOver)
    expect(reload).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('shows nothing during a review', () => {
    serviceWorker(true)
    const reload = vi.fn()
    render(<UpdateBanner quiet reload={reload} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    act(takeOver)
    expect(reload).not.toHaveBeenCalled()
  })
})
