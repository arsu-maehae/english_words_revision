import { createMemoizedLoader } from './memoizedLoader.ts'

describe('createMemoizedLoader', () => {
  it('runs the fetcher once and shares the result', async () => {
    const fetcher = vi.fn().mockResolvedValue('value')
    const loader = createMemoizedLoader<string>(fetcher)
    expect(loader.peek()).toBeUndefined()
    const [a, b] = await Promise.all([loader.load(), loader.load()])
    expect([a, b]).toEqual(['value', 'value'])
    expect(await loader.load()).toBe('value')
    expect(fetcher).toHaveBeenCalledOnce()
    expect(loader.peek()).toBe('value')
  })

  it('passes options to the call that starts the load only', async () => {
    const fetcher = vi.fn().mockResolvedValue(1)
    const loader = createMemoizedLoader<number, { n: number }>(fetcher)
    await loader.load({ n: 1 })
    await loader.load({ n: 2 })
    expect(fetcher).toHaveBeenCalledExactlyOnceWith({ n: 1 })
  })

  it('does not remember failures', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce('ok')
    const loader = createMemoizedLoader<string>(fetcher)
    await expect(loader.load()).rejects.toThrow('x')
    expect(loader.peek()).toBeUndefined()
    expect(await loader.load()).toBe('ok')
  })

  it('reset forgets the value', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second')
    const loader = createMemoizedLoader<string>(fetcher)
    await loader.load()
    loader.reset()
    expect(loader.peek()).toBeUndefined()
    expect(await loader.load()).toBe('second')
  })
})
