/**
 * How far this device's clock is from the server's, and what is done about
 * dates from the future. Last writer wins by the device's clock. Pure.
 */

/** Further off than this, and the user is told. */
export const SKEW_WARNING_MS = 2 * 60_000
/** Nothing is uploaded dated later than the server's time plus this. */
export const MAX_AHEAD_MS = 60_000

/**
 * How far ahead of the server this device is (negative: behind), from the
 * `Date` header of one response. The header counts whole seconds.
 */
export function skewFrom(
  dateHeader: string | null,
  sentAt: number,
  receivedAt: number,
): number | undefined {
  const server = dateHeader === null ? NaN : Date.parse(dateHeader)
  if (Number.isNaN(server)) return undefined
  return (sentAt + receivedAt) / 2 - (server + 500)
}

export const skewMinutes = (skewMs: number): number => Math.round(Math.abs(skewMs) / 60_000)

/**
 * New times for those later than `max`, by old time. They keep their order, so
 * that a review made after a reset still counts as after it: the latest becomes
 * `max`, the one before it a millisecond earlier, and so on.
 */
export function clampStamps(stamps: readonly number[], max: number): Map<number, number> {
  const late = [...new Set(stamps.filter((stamp) => stamp > max))].sort((a, b) => a - b)
  return new Map(late.map((stamp, i) => [stamp, max - (late.length - 1 - i)]))
}
