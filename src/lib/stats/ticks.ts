/**
 * Whole-number axis ticks from 0 to at least `max`, in steps of 1, 2 or 5
 * times a power of ten, at most `count` steps.
 */
export function axisTicks(max: number, count = 4): number[] {
  const rough = Math.max(1, max) / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const factor = [1, 2, 5, 10].find((f) => f * power >= rough) ?? 10
  const step = Math.max(1, factor * power)
  const steps = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: steps + 1 }, (_, i) => i * step)
}
