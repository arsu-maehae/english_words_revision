import { authErrorKind } from './authErrors.ts'
import { codeDigits, cooldownLeft } from './codeEntry.ts'
import { createFakeAuth } from './fakeAuth.ts'
import { PENDING_CODE_KEY, readPendingCode, savePendingCode } from './pendingCode.ts'

afterEach(() => {
  localStorage.clear()
})

describe('the code field', () => {
  it('keeps digits only, whatever the length', () => {
    expect(codeDigits(' 123 456 ')).toBe('123456')
    expect(codeDigits('1234-5678 90')).toBe('1234567890')
    expect(codeDigits('abc')).toBe('')
  })

  it('counts down a minute before another code', () => {
    expect(cooldownLeft(undefined, 0)).toBe(0)
    expect(cooldownLeft(1000, 1000)).toBe(60)
    expect(cooldownLeft(1000, 31_500)).toBe(30)
    expect(cooldownLeft(1000, 61_000)).toBe(0)
  })
})

describe('authErrorKind', () => {
  it('reads a request with no answer as the network', () => {
    expect(authErrorKind({ name: 'AuthRetryableFetchError', status: 0 }, 'send')).toBe('network')
    expect(authErrorKind({ name: 'AuthRetryableFetchError', status: 503 }, 'verify')).toBe(
      'network',
    )
  })

  it('reads a bad request by the step it came from', () => {
    expect(authErrorKind({ code: 'validation_failed', status: 400 }, 'send')).toBe('invalid-email')
    expect(authErrorKind({ code: 'validation_failed', status: 400 }, 'verify')).toBe('wrong-code')
  })

  it('reads any 429 as a rate limit', () => {
    expect(authErrorKind({ status: 429 }, 'verify')).toBe('rate-limit')
  })
})

describe('a code that is still pending', () => {
  it('survives a reload, for an hour', () => {
    savePendingCode({ email: 'a@example.com', sentAt: 1000 })
    expect(readPendingCode(2000)).toEqual({ email: 'a@example.com', sentAt: 1000 })
    expect(readPendingCode(1000 + 60 * 60_000)).toBeUndefined()
  })

  it('is forgotten when cleared, and junk is ignored', () => {
    savePendingCode({ email: 'a@example.com', sentAt: 1000 })
    savePendingCode(undefined)
    expect(readPendingCode(2000)).toBeUndefined()
    for (const junk of ['not json', 'null', '{"email":5}']) {
      localStorage.setItem(PENDING_CODE_KEY, junk)
      expect(readPendingCode(2000)).toBeUndefined()
    }
  })
})

describe('the fake sign-in service', () => {
  it('takes each code once, and sends one a minute', async () => {
    let now = 0
    const auth = createFakeAuth({ now: () => now })
    await auth.sendCode('a@example.com')
    await expect(auth.sendCode('a@example.com')).rejects.toMatchObject({ kind: 'rate-limit' })
    const code = auth.codeFor('a@example.com') ?? ''
    await expect(auth.verifyCode('a@example.com', '0')).rejects.toMatchObject({
      kind: 'wrong-code',
    })
    await expect(auth.verifyCode('a@example.com', code)).resolves.toMatchObject({
      email: 'a@example.com',
    })
    await expect(auth.verifyCode('a@example.com', code)).rejects.toMatchObject({
      kind: 'wrong-code',
    })
    now = 60_000
    await expect(auth.sendCode('a@example.com')).resolves.toBeUndefined()
  })
})
