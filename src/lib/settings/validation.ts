import type { Direction } from '../../types/card.ts'

export interface Range {
  min: number
  max: number
}

export const NEW_CARDS_RANGE: Range = { min: 0, max: 2000 }
export const MAX_REVIEWS_RANGE: Range = { min: 0, max: 1000 }
/** Desired retention, in percent. */
export const RETENTION_RANGE: Range = { min: 70, max: 97 }

/** The whole number typed, or undefined if it isn't one within the range. */
export function parseLimit(text: string, { min, max }: Range): number | undefined {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return undefined
  const value = Number(trimmed)
  return value >= min && value <= max ? value : undefined
}

export type DirectionChoice = 'en-th' | 'th-en' | 'both'
export const DIRECTION_CHOICES: readonly DirectionChoice[] = ['en-th', 'th-en', 'both']

export function directionChoice(directions: readonly Direction[]): DirectionChoice {
  if (directions.includes('en-th') && directions.includes('th-en')) return 'both'
  return directions.includes('th-en') ? 'th-en' : 'en-th'
}

/** Always at least one direction. */
export function chosenDirections(choice: DirectionChoice): Direction[] {
  return choice === 'both' ? ['en-th', 'th-en'] : [choice]
}
