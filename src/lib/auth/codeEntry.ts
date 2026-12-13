/** The rules of the two sign-in fields, and the wait between codes. Pure. */

/** The server sends at most one code a minute to an address. */
export const RESEND_COOLDOWN_MS = 60_000

/**
 * What the code field keeps: digits only, so a pasted "123 456" works. No
 * length is assumed, because the server's is configurable.
 */
export const codeDigits = (input: string): string => input.replace(/\D/g, '')

/** Whole seconds until another code may be asked for; 0 when it may be. */
export function cooldownLeft(sentAt: number | undefined, now: number): number {
  if (sentAt === undefined) return 0
  return Math.max(0, Math.ceil((sentAt + RESEND_COOLDOWN_MS - now) / 1000))
}
