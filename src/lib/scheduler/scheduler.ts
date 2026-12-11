import { createEmptyCard, fsrs, generatorParameters, Rating, type FSRS, type Grade } from 'ts-fsrs'
import { fromStoredCard, toStoredCard, toStoredReviewLog } from '../../db/mappers.ts'
import type { Direction, StoredCard } from '../../types/card.ts'
import type { NewReviewLogEntry } from '../../types/review.ts'
import type { Settings } from '../../types/settings.ts'

export { Rating, type Grade }

/** The four answer buttons, in display order. */
export const GRADES = [
  Rating.Again,
  Rating.Hard,
  Rating.Good,
  Rating.Easy,
] as const satisfies readonly Grade[]

export interface SchedulerConfig {
  /** ts-fsrs `request_retention`: the target probability of recall. */
  desiredRetention: number
  /**
   * ts-fsrs `enable_fuzz`: spread intervals by a few percent so cards learned
   * together don't all fall due together. On in the app, off in tests so that
   * results are deterministic.
   */
  enableFuzz: boolean
}

/** The app's scheduler config for these settings (fuzz on). Tests pass `enableFuzz: false`. */
export function schedulerConfig(
  settings: Pick<Settings, 'desiredRetention'>,
  enableFuzz = true,
): SchedulerConfig {
  return { desiredRetention: settings.desiredRetention, enableFuzz }
}

function createScheduler(config: SchedulerConfig): FSRS {
  return fsrs(
    generatorParameters({
      request_retention: config.desiredRetention,
      enable_fuzz: config.enableFuzz,
    }),
  )
}

/** A brand-new card for a word + direction, as it would be stored on its first review. */
export function newStoredCard(wordId: string, direction: Direction, now: number): StoredCard {
  return toStoredCard(wordId, direction, createEmptyCard(new Date(now)))
}

/** When the card would next be due for each answer (epoch ms). */
export type IntervalPreview = Record<Grade, number>

/**
 * The next due time for each of Again / Hard / Good / Easy, without changing
 * anything. Used to label the answer buttons ("10m", "3d", ...).
 */
export function previewIntervals(
  card: StoredCard,
  now: number,
  config: SchedulerConfig,
): IntervalPreview {
  const options = createScheduler(config).repeat(fromStoredCard(card), new Date(now))
  return {
    [Rating.Again]: options[Rating.Again].card.due.getTime(),
    [Rating.Hard]: options[Rating.Hard].card.due.getTime(),
    [Rating.Good]: options[Rating.Good].card.due.getTime(),
    [Rating.Easy]: options[Rating.Easy].card.due.getTime(),
  }
}

/** Longest time one review counts for (ms). A card left open for minutes counts as this. */
export const MAX_REVIEW_DURATION_MS = 60_000

/** A measured duration as stored: whole milliseconds, between 0 and 60 s. */
export function capReviewDuration(ms: number): number {
  if (!Number.isFinite(ms)) return 0
  return Math.min(Math.max(0, Math.round(ms)), MAX_REVIEW_DURATION_MS)
}

export interface RateResult {
  /** The card after the review, ready to store. */
  card: StoredCard
  /** The review log row to append (without its id). */
  log: NewReviewLogEntry
}

/**
 * Apply an answer to a card at `now`. Pure: stores nothing. `durationMs` is
 * the time the card was on screen; it is capped at 60 s and stored on the log.
 */
export function rate(
  card: StoredCard,
  rating: Grade,
  now: number,
  config: SchedulerConfig,
  durationMs?: number,
): RateResult {
  const result = createScheduler(config).next(fromStoredCard(card), new Date(now), rating)
  const log = toStoredReviewLog(card.id, result.log)
  return {
    card: toStoredCard(card.wordId, card.direction, result.card),
    log: durationMs === undefined ? log : { ...log, durationMs: capReviewDuration(durationMs) },
  }
}
