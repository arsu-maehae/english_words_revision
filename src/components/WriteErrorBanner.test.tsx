import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clearWriteError, reportWriteError } from './writeError.ts'
import WriteErrorBanner from './WriteErrorBanner.tsx'

afterEach(() => {
  clearWriteError()
})

describe('WriteErrorBanner', () => {
  it('stays out of the way until a write fails, then says so until dismissed', async () => {
    const user = userEvent.setup()
    render(<WriteErrorBanner />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    act(reportWriteError)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your last action couldn’t be saved. Please try again.',
    )
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a failure that happened before it appeared', () => {
    reportWriteError()
    render(<WriteErrorBanner />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
