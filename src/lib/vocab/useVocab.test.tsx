import { act, renderHook, waitFor } from '@testing-library/react'
import { loadVocab, peekVocab } from './loadVocab.ts'
import { makeEntry, makeVocab } from './testFixtures.ts'
import { useVocab } from './useVocab.ts'

vi.mock('./loadVocab.ts', () => ({ loadVocab: vi.fn(), peekVocab: vi.fn() }))

const vocab = makeVocab([makeEntry({ word: 'x' })])

beforeEach(() => {
  vi.mocked(peekVocab).mockReturnValue(undefined)
})

describe('useVocab', () => {
  it('goes from loading to ready', async () => {
    vi.mocked(loadVocab).mockResolvedValue(vocab)
    const { result } = renderHook(() => useVocab())
    expect(result.current.status).toBe('loading')
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    expect(result.current).toMatchObject({ status: 'ready', data: vocab })
  })

  it('starts ready when the vocabulary is already loaded', () => {
    vi.mocked(peekVocab).mockReturnValue(vocab)
    vi.mocked(loadVocab).mockResolvedValue(vocab)
    const { result } = renderHook(() => useVocab())
    expect(result.current.status).toBe('ready')
  })

  it('exposes errors, and retry loads again', async () => {
    vi.mocked(loadVocab).mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(vocab)
    const { result } = renderHook(() => useVocab())
    await waitFor(() => {
      expect(result.current.status).toBe('error')
    })
    expect(result.current).toMatchObject({ error: { message: 'boom' } })

    act(() => {
      result.current.retry()
    })
    expect(result.current.status).toBe('loading')
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
  })
})
