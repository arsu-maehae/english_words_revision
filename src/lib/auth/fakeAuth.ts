/**
 * A sign-in service in memory, for tests. It behaves like the real one where
 * the app can tell: one code per address, a single use, one a minute, and a
 * session that the server can end.
 */
import { AuthError, type Account, type AuthBackend, type AuthErrorKind } from './authBackend.ts'
import { RESEND_COOLDOWN_MS } from './codeEntry.ts'

export interface FakeAuth extends AuthBackend {
  offline: boolean
  /** Fail the next call like this, once. */
  failNext: AuthErrorKind | undefined
  /** The code last sent to an address, as if read from the email. */
  codeFor(email: string): string | undefined
  /** As when a refresh is rejected: the session goes, and listeners hear of it. */
  expire(): void
  /** Who the session belongs to. */
  readonly current: Account | undefined
  /** How many times this device's session was ended by the app. */
  signOuts: number
  readonly sent: string[]
}

export function createFakeAuth({ now = () => Date.now() } = {}): FakeAuth {
  const codes = new Map<string, { code: string; sentAt: number }>()
  const listeners = new Set<() => void>()
  let current: Account | undefined
  let next = 123456

  const check = () => {
    if (fake.offline) throw new AuthError('network')
    const kind = fake.failNext
    if (kind !== undefined) {
      fake.failNext = undefined
      throw new AuthError(kind)
    }
  }
  const end = () => {
    current = undefined
    for (const listener of listeners) listener()
  }

  const fake: FakeAuth = {
    offline: false,
    failNext: undefined,
    signOuts: 0,
    sent: [],
    get current() {
      return current
    },
    codeFor: (email) => codes.get(email)?.code,
    expire: end,
    sendCode(email) {
      return Promise.resolve().then(() => {
        check()
        if (!email.includes('@')) throw new AuthError('invalid-email')
        const last = codes.get(email)
        if (last !== undefined && now() - last.sentAt < RESEND_COOLDOWN_MS) {
          throw new AuthError('rate-limit')
        }
        codes.set(email, { code: String(next++), sentAt: now() })
        fake.sent.push(email)
      })
    },
    verifyCode(email, code) {
      return Promise.resolve().then(() => {
        check()
        if (codes.get(email)?.code !== code) throw new AuthError('wrong-code')
        codes.delete(email)
        current = { id: `id-${email}`, email }
        return current
      })
    },
    session() {
      return Promise.resolve().then(() => {
        if (fake.offline) return { status: 'offline' as const }
        return current === undefined
          ? { status: 'none' as const }
          : { status: 'active' as const, account: current }
      })
    },
    signOut() {
      return Promise.resolve().then(() => {
        fake.signOuts += 1
        end()
      })
    },
    onSessionEnded(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  return fake
}
