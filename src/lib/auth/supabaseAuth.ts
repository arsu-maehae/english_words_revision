/**
 * Email-code sign-in through supabase-js. Load it through loadSync(). The
 * library keeps the session in localStorage and refreshes it by itself.
 */
import type { Client } from '../sync/supabaseBackend.ts'
import { AuthError, type Account, type AuthBackend } from './authBackend.ts'
import { authErrorKind, type RawAuthError } from './authErrors.ts'

const accountOf = (user: { id: string; email?: string }): Account => ({
  id: user.id,
  email: user.email ?? '',
})

const failure = (error: RawAuthError & { message: string }, step: 'send' | 'verify') =>
  new AuthError(authErrorKind(error, step), error.message)

export function createSupabaseAuth(client: Client): AuthBackend {
  return {
    async sendCode(email) {
      // No redirect address: the code is typed into the app that asked for it.
      const { error } = await client.auth.signInWithOtp({ email })
      if (error) throw failure(error, 'send')
    },

    async verifyCode(email, code) {
      const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' })
      if (error) throw failure(error, 'verify')
      if (data.session === null) throw new AuthError('unknown', 'No session came back.')
      return accountOf(data.session.user)
    },

    async session() {
      const { data, error } = await client.auth.getSession()
      if (error) {
        return authErrorKind(error, 'verify') === 'network'
          ? { status: 'offline' }
          : { status: 'none' }
      }
      return data.session === null
        ? { status: 'none' }
        : { status: 'active', account: accountOf(data.session.user) }
    },

    async signOut() {
      // The default scope would sign the account out on every device.
      const { error } = await client.auth.signOut({ scope: 'local' })
      // This device's session is removed even when the server can't be told.
      if (error && authErrorKind(error, 'verify') !== 'network') {
        throw failure(error, 'verify')
      }
    },

    onSessionEnded(listener) {
      // A plain function: an async one can deadlock inside the library.
      const { data } = client.auth.onAuthStateChange((event) => {
        // Listeners may call back into the library, so leave the callback first.
        if (event === 'SIGNED_OUT') setTimeout(listener)
      })
      return () => {
        data.subscription.unsubscribe()
      }
    },
  }
}
