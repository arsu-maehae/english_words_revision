import { createMemoryRouter } from 'react-router-dom'
import { putBrowseUnderPanel } from './deepLink.ts'

const at = (entry: string | { pathname: string; search: string; state: unknown }) =>
  createMemoryRouter([{ path: '*', element: null }], { initialEntries: [entry] })
const url = (router: ReturnType<typeof at>) =>
  `${router.state.location.pathname}${router.state.location.search}`

describe('putBrowseUnderPanel', () => {
  it('puts Browse, with the same search and filters, under a linked word', async () => {
    const router = at('/browse?q=cat&level=A1&word=3000-cat')
    await putBrowseUnderPanel(router)
    expect(url(router)).toBe('/browse?q=cat&level=A1&word=3000-cat')
    expect(router.state.location.state).toEqual({ openedPanel: true })

    await router.navigate(-1)
    await vi.waitFor(() => {
      expect(url(router)).toBe('/browse?q=cat&level=A1')
    })
  })

  it.each(['/browse', '/browse?q=cat', '/?word=x', '/stats'])('leaves %s alone', async (entry) => {
    const router = at(entry)
    await putBrowseUnderPanel(router)
    expect(url(router)).toBe(entry)
    expect(router.state.location.state).toBeNull()
  })

  it('does nothing twice, e.g. after a reload of an opened panel', async () => {
    const router = at({ pathname: '/browse', search: '?word=x', state: { openedPanel: true } })
    const navigate = vi.spyOn(router, 'navigate')
    await putBrowseUnderPanel(router)
    expect(navigate).not.toHaveBeenCalled()
  })
})
