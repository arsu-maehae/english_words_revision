import { render, screen } from '@testing-library/react'
import { lazy } from 'react'
import PageBoundary from './PageBoundary.tsx'

describe('PageBoundary', () => {
  it('shows a loading note, then the page', async () => {
    const Page = lazy(() => Promise.resolve({ default: () => <p>the page</p> }))
    render(
      <PageBoundary>
        <Page />
      </PageBoundary>,
    )
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(await screen.findByText('the page')).toBeInTheDocument()
  })

  it('offers a reload if the page cannot be fetched', async () => {
    // React reports the caught error; it is expected here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Page = lazy(() => Promise.reject(new TypeError('Failed to fetch')))
    render(
      <PageBoundary>
        <Page />
      </PageBoundary>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
