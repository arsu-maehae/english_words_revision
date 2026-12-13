/** Sign in with a code sent by email: the address first, then the code. */
import { useEffect, useState } from 'react'
import { useT } from '../../i18n/index.ts'
import { loadAccount } from '../../lib/auth/account.ts'
import { AuthError, type AuthErrorKind } from '../../lib/auth/authBackend.ts'
import { codeDigits, cooldownLeft } from '../../lib/auth/codeEntry.ts'
import { readPendingCode, savePendingCode } from '../../lib/auth/pendingCode.ts'
import { field, muted, primary, secondary } from './styles.ts'

const kindOf = (error: unknown): AuthErrorKind =>
  error instanceof AuthError ? error.kind : 'unknown'

/** The controller may still have to be fetched, which needs a connection. */
const account = () =>
  loadAccount().catch(() => {
    throw new AuthError('network')
  })

export default function SignInForm({ initialEmail = '' }: { initialEmail?: string | undefined }) {
  const t = useT()
  const [pending, setPending] = useState(() => readPendingCode(Date.now()))
  const [email, setEmail] = useState(pending?.email ?? initialEmail)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'sending' | 'verifying'>()
  const [error, setError] = useState<AuthErrorKind>()
  const [now, setNow] = useState(() => Date.now())
  const wait = cooldownLeft(pending?.sentAt, now)

  useEffect(() => {
    if (wait === 0) return undefined
    const timer = setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => {
      clearInterval(timer)
    }
  }, [wait])

  async function send(address: string) {
    setBusy('sending')
    setError(undefined)
    try {
      await (await account()).sendCode(address)
      const sent = { email: address, sentAt: Date.now() }
      savePendingCode(sent)
      setPending(sent)
      setNow(sent.sentAt)
      setCode('')
    } catch (failure) {
      setError(kindOf(failure))
    }
    setBusy(undefined)
  }

  async function verify(address: string) {
    setBusy('verifying')
    setError(undefined)
    try {
      await (await account()).verifyCode(address, code)
      // Used up, whether or not there is now a question to answer.
      savePendingCode(undefined)
      setPending(undefined)
      setCode('')
    } catch (failure) {
      setError(kindOf(failure))
    }
    setBusy(undefined)
  }

  const problem = error && (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {t(`account.error.${error}`)}
    </p>
  )

  if (pending === undefined) {
    return (
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (email.trim() !== '' && busy === undefined) void send(email.trim())
        }}
      >
        <label className="block text-sm font-medium">
          {t('account.email')}
          <input
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
            }}
            className={field}
          />
        </label>
        {problem}
        <button
          type="submit"
          className={primary}
          disabled={email.trim() === '' || busy !== undefined}
        >
          {t(busy === 'sending' ? 'account.sending' : 'account.sendCode')}
        </button>
      </form>
    )
  }

  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (code !== '' && busy === undefined) void verify(pending.email)
      }}
    >
      <p role="status" className="text-sm break-words">
        {t('account.codeSent', { email: pending.email })}
      </p>
      <p className={muted}>{t('account.codeHint')}</p>
      <label className="block text-sm font-medium">
        {t('account.code')}
        {/* No maxLength: how long the code is, is up to the server. */}
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          spellCheck={false}
          value={code}
          onChange={(event) => {
            setCode(codeDigits(event.target.value))
          }}
          className={`${field} tracking-widest tabular-nums`}
        />
      </label>
      {problem}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary} disabled={code === '' || busy !== undefined}>
          {t(busy === 'verifying' ? 'account.verifying' : 'account.verify')}
        </button>
        <button
          type="button"
          className={secondary}
          disabled={wait > 0 || busy !== undefined}
          onClick={() => {
            void send(pending.email)
          }}
        >
          {wait > 0 ? t('account.resendIn', { seconds: wait }) : t('account.resend')}
        </button>
        <button
          type="button"
          className={secondary}
          onClick={() => {
            savePendingCode(undefined)
            setPending(undefined)
            setError(undefined)
          }}
        >
          {t('account.changeEmail')}
        </button>
      </div>
    </form>
  )
}
