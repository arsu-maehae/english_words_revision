/** What the app needs from a sign-in service. */

export interface Account {
  id: string
  email: string
}

/** The session this device holds, as far as it can be told right now. */
export type SessionCheck =
  | { status: 'active'; account: Account }
  /** There is no session: never signed in, signed out, or it has expired. */
  | { status: 'none' }
  /** It could not be checked. That says nothing about whether it is still good. */
  | { status: 'offline' }

export type AuthErrorKind =
  | 'invalid-email'
  | 'wrong-code'
  | 'rate-limit'
  | 'signup-disabled'
  | 'email-not-allowed'
  | 'network'
  | 'unknown'

export class AuthError extends Error {
  readonly kind: AuthErrorKind

  constructor(kind: AuthErrorKind, message: string = kind) {
    super(message)
    this.name = 'AuthError'
    this.kind = kind
  }
}

/** Sign-in by a one-time code sent by email. Failures are `AuthError`s. */
export interface AuthBackend {
  sendCode(email: string): Promise<void>
  /** Starts a session on this device. The code's length is the server's business. */
  verifyCode(email: string, code: string): Promise<Account>
  session(): Promise<SessionCheck>
  /** End the session of THIS device only. Other devices stay signed in. */
  signOut(): Promise<void>
  /**
   * Called when the session ends, for whatever reason: a sign-out here or in
   * another tab, or a refresh the server rejected. Returns how to stop listening.
   */
  onSessionEnded(listener: () => void): () => void
}
