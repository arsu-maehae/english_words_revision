import {
  chosenDirections,
  directionChoice,
  DIRECTION_CHOICES,
  MAX_REVIEWS_RANGE,
  NEW_CARDS_RANGE,
  parseLimit,
} from './validation.ts'

describe('parseLimit', () => {
  it.each([
    ['0', 0],
    ['20', 20],
    [' 200 ', 200],
    ['201', 201],
    ['2000', 2000],
    ['007', 7],
  ])('accepts "%s"', (text, value) => {
    expect(parseLimit(text, NEW_CARDS_RANGE)).toBe(value)
  })

  it.each(['', ' ', '-1', '2001', '1.5', '1e2', 'ten', '2 0', '+3'])('refuses "%s"', (text) => {
    expect(parseLimit(text, NEW_CARDS_RANGE)).toBeUndefined()
  })

  it('uses the range it is given', () => {
    expect(parseLimit('1000', MAX_REVIEWS_RANGE)).toBe(1000)
    expect(parseLimit('1001', MAX_REVIEWS_RANGE)).toBeUndefined()
  })
})

describe('direction choices', () => {
  it('round-trip, and never leave none', () => {
    for (const choice of DIRECTION_CHOICES) {
      const directions = chosenDirections(choice)
      expect(directions.length).toBeGreaterThan(0)
      expect(directionChoice(directions)).toBe(choice)
    }
  })
})
