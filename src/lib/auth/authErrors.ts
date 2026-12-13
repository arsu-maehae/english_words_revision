/** Which message a failed sign-in request gets. Pure. */
import type { AuthErrorKind } from './authBackend.ts'

/** The parts of a supabase-js error that tell failures apart. */
export interface RawAuthError {
  name?: string
  /** The documented error code, when the server answered. */
  code?: string
  /** 0 or absent: no answer at all. */
  status?: number
}

export function authErrorKind(error: RawAuthError, step: 'send' | 'verify'): AuthErrorKind {
  const { name, code, status } = error
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return 'rate-limit'
  }
  if (status === 429) return 'rate-limit'
  if (name === 'AuthRetryableFetchError' || status === 0) return 'network'
  switch (code) {
    // A wrong code and an expired one get the same answer from the server.
    case 'otp_expired':
      return 'wrong-code'
    case 'validation_failed':
      return step === 'send' ? 'invalid-email' : 'wrong-code'
    case 'email_address_invalid':
      return 'invalid-email'
    case 'signup_disabled':
    case 'otp_disabled':
    case 'email_provider_disabled':
      return 'signup-disabled'
    case 'email_address_not_authorized':
      return 'email-not-allowed'
    default:
      return 'unknown'
  }
}
