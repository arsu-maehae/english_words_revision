import { formatDuration } from './formatDuration.ts'

describe('formatDuration', () => {
  it.each([
    [0, '0 s', '0 วินาที'],
    [-100, '0 s', '0 วินาที'],
    [400, '0 s', '0 วินาที'],
    [45_000, '45 s', '45 วินาที'],
    [60_000, '1 min', '1 นาที'],
    [200_000, '3 min 20 s', '3 นาที 20 วินาที'],
    [3_600_000, '1 h', '1 ชม.'],
    [3_900_000, '1 h 5 min', '1 ชม. 5 นาที'],
    [3_930_000, '1 h 5 min', '1 ชม. 5 นาที'],
  ])('%d ms', (ms, en, th) => {
    expect(formatDuration(ms, 'en')).toBe(en)
    expect(formatDuration(ms, 'th')).toBe(th)
  })

  it('rounds to the nearest second', () => {
    expect(formatDuration(59_600, 'en')).toBe('1 min')
    expect(formatDuration(1_500, 'en')).toBe('2 s')
  })
})
