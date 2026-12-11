import { renderHook, waitFor } from '@testing-library/react'
import { loadTranslations, peekTranslations } from './loadTranslations.ts'
import { useTranslations } from './useTranslations.ts'
import { createLoadedTranslations } from './validateTranslations.ts'

vi.mock('./loadTranslations.ts', () => ({ loadTranslations: vi.fn(), peekTranslations: vi.fn() }))

const loaded = createLoadedTranslations({ w1: { thai: 'ก', verified: false } })

beforeEach(() => {
  vi.mocked(peekTranslations).mockReturnValue(undefined)
})

describe('useTranslations', () => {
  it('goes from loading to ready, and a missing word is just undefined', async () => {
    vi.mocked(loadTranslations).mockResolvedValue(loaded)
    const { result } = renderHook(() => useTranslations())
    expect(result.current.status).toBe('loading')
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    if (result.current.status !== 'ready') throw new Error('not ready')
    expect(result.current.data.getTranslation('w1')?.thai).toBe('ก')
    expect(result.current.data.getTranslation('missing')).toBeUndefined()
  })

  it('starts ready when already loaded', () => {
    vi.mocked(peekTranslations).mockReturnValue(loaded)
    vi.mocked(loadTranslations).mockResolvedValue(loaded)
    expect(renderHook(() => useTranslations()).result.current.status).toBe('ready')
  })

  it('exposes load errors', async () => {
    vi.mocked(loadTranslations).mockRejectedValue(new Error('boom'))
    const { result } = renderHook(() => useTranslations())
    await waitFor(() => {
      expect(result.current.status).toBe('error')
    })
  })
})
