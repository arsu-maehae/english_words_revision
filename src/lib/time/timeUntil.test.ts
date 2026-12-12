import { timeUntil } from './timeUntil.ts'

const MIN = 60_000

describe('timeUntil', () => {
  it.each([
    [0, 'min', 1],
    [1, 'min', 1],
    [MIN, 'min', 1],
    [MIN + 1, 'min', 2],
    [25 * MIN, 'min', 25],
    [59 * MIN, 'min', 59],
    [59 * MIN + 1, 'h', 1],
    [89 * MIN, 'h', 1],
    [90 * MIN, 'h', 2],
    [5 * 60 * MIN, 'h', 5],
  ])('%i ms is %s %i', (ms, unit, count) => {
    expect(timeUntil(ms)).toEqual({ unit, count })
  })
})
