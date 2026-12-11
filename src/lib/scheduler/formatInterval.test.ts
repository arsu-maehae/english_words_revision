import { formatInterval } from './formatInterval.ts'

const SEC = 1000
const MIN = 60 * SEC
const HOUR = 60 * MIN
const DAY = 24 * HOUR

describe('formatInterval (en)', () => {
  it.each([
    [0, '<1m'],
    [-5000, '<1m'],
    [59 * SEC, '<1m'],
    [60 * SEC, '1m'],
    [10 * MIN, '10m'],
    [89 * SEC, '1m'],
    [90 * SEC, '2m'],
    [59 * MIN, '59m'],
    [59.6 * MIN, '1h'],
    [60 * MIN, '1h'],
    [90 * MIN, '1.5h'],
    [5 * HOUR, '5h'],
    [23.9 * HOUR, '23.9h'],
    [23.97 * HOUR, '1d'],
    [24 * HOUR, '1d'],
    [3 * DAY, '3d'],
    [29 * DAY, '29d'],
    [29.6 * DAY, '1mo'],
    [30 * DAY, '1mo'],
    [45 * DAY, '1.5mo'],
    [90 * DAY, '3mo'],
    [300 * DAY, '10mo'],
    [340 * DAY, '11.3mo'],
    [359 * DAY, '1y'],
    [364 * DAY, '1y'],
    [365 * DAY, '1y'],
    [438 * DAY, '1.2y'],
    [3 * 365 * DAY, '3y'],
  ])('%d ms -> %s', (ms, label) => {
    expect(formatInterval(ms, 'en')).toBe(label)
  })

  it('never shows 60m, 24h, 30d or 12mo', () => {
    for (let ms = 0; ms < 400 * DAY; ms += 7 * MIN + 13 * SEC) {
      expect(formatInterval(ms, 'en')).not.toMatch(/^(60m|24h|30d|12mo)$/)
    }
  })
})

describe('formatInterval (th)', () => {
  it.each([
    [0, '<1 นาที'],
    [10 * MIN, '10 นาที'],
    [90 * MIN, '1.5 ชม.'],
    [DAY, '1 วัน'],
    [3 * DAY, '3 วัน'],
    [90 * DAY, '3 เดือน'],
    [45 * DAY, '1.5 เดือน'],
    [438 * DAY, '1.2 ปี'],
    [365 * DAY, '1 ปี'],
  ])('%d ms -> %s', (ms, label) => {
    expect(formatInterval(ms, 'th')).toBe(label)
  })
})
