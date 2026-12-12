import { axisTicks } from './ticks.ts'

describe('axisTicks', () => {
  it.each([
    [0, [0, 1]],
    [1, [0, 1]],
    [3, [0, 1, 2, 3]],
    [7, [0, 2, 4, 6, 8]],
    [34, [0, 10, 20, 30, 40]],
    [100, [0, 50, 100]],
    [101, [0, 50, 100, 150]],
    [999, [0, 500, 1000]],
  ])('for a maximum of %i', (max, ticks) => {
    expect(axisTicks(max)).toEqual(ticks)
  })
})
