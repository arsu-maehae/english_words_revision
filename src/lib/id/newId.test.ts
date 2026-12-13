import { newId } from './newId.ts'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const real = globalThis.crypto

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('newId', () => {
  it('uses crypto.randomUUID when the page has it', () => {
    const spy = vi
      .spyOn(crypto, 'randomUUID')
      .mockReturnValue('11111111-2222-4333-8444-555555555555')
    expect(newId()).toBe('11111111-2222-4333-8444-555555555555')
    expect(spy).toHaveBeenCalledOnce()
  })

  describe('without it, as on a plain-HTTP page', () => {
    const insecure = (getRandomValues: (array: Uint8Array<ArrayBuffer>) => Uint8Array) => {
      vi.stubGlobal('crypto', { getRandomValues })
    }

    it('still makes version 4 UUIDs, different every time', () => {
      insecure((array) => real.getRandomValues(array))
      const ids = Array.from({ length: 100 }, newId)
      for (const id of ids) expect(id).toMatch(UUID_V4)
      expect(new Set(ids).size).toBe(ids.length)
    })

    it('sets the version and variant bits whatever the random bytes are', () => {
      insecure((array) => array.fill(0x00))
      expect(newId()).toBe('00000000-0000-4000-8000-000000000000')
      insecure((array) => array.fill(0xff))
      expect(newId()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
    })
  })
})
