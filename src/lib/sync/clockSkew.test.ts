import { clampStamps, skewFrom, skewMinutes } from './clockSkew.ts'
import { withSyncLock } from './lock.ts'

describe('skewFrom', () => {
  const server = 'Sun, 13 Dec 2026 11:00:00 GMT'
  const at = Date.parse(server)

  it('compares the middle of the request with the middle of the server’s second', () => {
    expect(skewFrom(server, at + 400, at + 600)).toBe(0)
    expect(skewFrom(server, at + 600_500, at + 600_500)).toBe(600_000)
    expect(skewFrom(server, at - 59_500, at - 59_500)).toBe(-60_000)
  })

  it('says nothing without a readable header', () => {
    expect(skewFrom(null, at, at)).toBeUndefined()
    expect(skewFrom('soon', at, at)).toBeUndefined()
  })

  it('rounds to minutes for the message, whichever way it is off', () => {
    expect(skewMinutes(-10 * 60_000 - 20_000)).toBe(10)
  })
})

describe('clampStamps', () => {
  it('leaves what is not too late', () => {
    expect(clampStamps([1, 50, 100], 100).size).toBe(0)
  })

  it('brings late ones back to the limit, in the order they were', () => {
    expect(clampStamps([900, 50, 500, 700, 500], 100)).toEqual(
      new Map([
        [500, 98],
        [700, 99],
        [900, 100],
      ]),
    )
  })
})

describe('withSyncLock', () => {
  it('runs one thing at a time, in order, and carries on after a failure', async () => {
    const seen: string[] = []
    const work = (name: string, fails = false) =>
      withSyncLock(async () => {
        seen.push(`${name} starts`)
        await new Promise((done) => setTimeout(done, 5))
        seen.push(`${name} ends`)
        if (fails) throw new Error(name)
        return name
      })
    const results = await Promise.allSettled([work('a'), work('b', true), work('c')])
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled'])
    expect(seen).toEqual(['a starts', 'a ends', 'b starts', 'b ends', 'c starts', 'c ends'])
  })
})
