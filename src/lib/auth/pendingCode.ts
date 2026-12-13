/**
 * The address a code was sent to, kept until it is used. A phone often reloads
 * an installed app while its owner reads the email, and the code field has to
 * still be there afterwards.
 */
export interface PendingCode {
  email: string
  /** When the code was asked for (epoch ms). */
  sentAt: number
}

export const PENDING_CODE_KEY = 'vocab-srs:pending-code'

/** A code is good for an hour by default. */
const KEEP_MS = 60 * 60_000

export function readPendingCode(now: number): PendingCode | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_CODE_KEY) ?? 'null') as unknown
    if (typeof value !== 'object' || value === null) return undefined
    const { email, sentAt } = value as Partial<PendingCode>
    if (typeof email !== 'string' || typeof sentAt !== 'number') return undefined
    return now - sentAt < KEEP_MS ? { email, sentAt } : undefined
  } catch {
    return undefined
  }
}

/** Storage can be full or forbidden; signing in works without this. */
export function savePendingCode(pending: PendingCode | undefined): void {
  try {
    if (pending === undefined) localStorage.removeItem(PENDING_CODE_KEY)
    else localStorage.setItem(PENDING_CODE_KEY, JSON.stringify(pending))
  } catch {
    // Nothing to do.
  }
}
