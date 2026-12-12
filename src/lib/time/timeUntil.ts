/** A wait as shown to the user: whole minutes below an hour, whole hours from there. */
export interface TimeUntil {
  unit: 'min' | 'h'
  count: number
}

/**
 * How far off something is. Minutes round up, so it is never "0 min" or
 * sooner than promised; hours round to the nearest.
 */
export function timeUntil(ms: number): TimeUntil {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  return minutes < 60
    ? { unit: 'min', count: minutes }
    : { unit: 'h', count: Math.round(minutes / 60) }
}
