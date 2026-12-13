/**
 * Signing in and out, and keeping the device in step while signed in.
 *
 * Who is signed in is what the database says (`syncState`), so every tab agrees
 * and a sign-out can be told from a session that merely ended: signing out
 * writes `signedIn: false` BEFORE the session is dropped, and nothing else does.
 */
import { clearDevice, hasOwnData } from '../../db/dataRepo.ts'
import { watchOutbox, watchSyncState } from '../../db/syncRepo.ts'
import * as syncState from '../../db/syncStateRepo.ts'
import { createSyncEngine, type SyncResult } from '../sync/engine.ts'
import type { SyncBackend } from '../sync/backend.ts'
import { withSyncLock } from '../sync/lock.ts'
import { createSyncScheduler, type SyncScheduler } from '../sync/scheduler.ts'
import { accountStore, type Remote } from './account.ts'
import { AuthError, type Account, type SessionCheck } from './authBackend.ts'

export const SYNC_EVERY_MS = 5 * 60_000

/** Where supabase-js keeps the session. */
const SESSION_KEY = /^sb-.+-auth-token/

function sessionKeys(): string[] {
  try {
    return Object.keys(localStorage).filter((key) => SESSION_KEY.test(key))
  } catch {
    return []
  }
}

export interface AccountController {
  start(): Promise<void>
  sendCode(email: string): Promise<void>
  /** Signs in, unless there is a question to answer first (see the store). */
  verifyCode(email: string, code: string): Promise<void>
  /** Yes: combine this device's data with the account. */
  confirmMerge(): Promise<void>
  /** Clear this device's data and take the new account. Back it up first. */
  replaceDeviceData(): Promise<void>
  /** No: end the new session and leave the device as it was. */
  cancelSignIn(): Promise<void>
  /** Sync at once. False if it did not succeed. */
  syncNow(): Promise<boolean>
  signOut(options: { removeData: boolean }): Promise<void>
  /** Delete everything the account stores, then sign out. The data here stays. */
  deleteCloudData(): Promise<void>
  /** Stop for good. Resolves once a round already running has finished. */
  dispose(): Promise<void>
}

export function createAccountController({
  loadRemote,
  intervalMs = SYNC_EVERY_MS,
}: {
  loadRemote: () => Promise<Remote>
  intervalMs?: number
}): AccountController {
  let loaded: Promise<Remote> | undefined
  let scheduler: SyncScheduler | undefined
  let connecting: Promise<void> | undefined
  let started: Promise<void> | undefined
  /** Changes whenever the connection is dropped: late answers are then ignored. */
  let generation = 0
  /** Between a code being verified and the sign-in being agreed to. */
  let verifying = false
  let disposed = false
  const cleanups: (() => void)[] = []

  /** The services, fetched once. A failed fetch is tried again next time. */
  function remote(): Promise<Remote> {
    loaded ??= loadRemote().then(
      (services) => {
        cleanups.push(services.auth.onSessionEnded(() => void sessionEnded()))
        return services
      },
      (error: unknown) => {
        loaded = undefined
        throw error
      },
    )
    return loaded
  }

  /** The same, for something the user asked for: failing is a message. */
  async function reach(): Promise<Remote> {
    try {
      return await remote()
    } catch {
      throw new AuthError('network')
    }
  }

  function disconnect(): void {
    generation += 1
    // Whatever is being set up is now stale: the next call starts over.
    connecting = undefined
    scheduler?.stop()
    scheduler = undefined
  }

  async function checkSession(): Promise<SessionCheck> {
    try {
      return await (await remote()).auth.session()
    } catch {
      // Not even the library could be fetched.
      return { status: 'offline' }
    }
  }

  function connect(): Promise<void> {
    if (connecting !== undefined) return connecting
    const attempt = establish().finally(() => {
      if (connecting === attempt) connecting = undefined
    })
    connecting = attempt
    return attempt
  }

  /** Start syncing, if signed in and the session allows it. */
  async function establish(): Promise<void> {
    const state = await syncState.getSyncState()
    if (!state.signedIn || scheduler !== undefined || verifying || disposed) return
    const mine = generation
    const check = await checkSession()
    const services = check.status === 'active' ? await remote() : undefined
    if (mine !== generation) return
    if (check.status === 'offline') {
      accountStore.set({ status: 'offline' })
      return
    }
    // A session of some other account is never used for this device's data.
    if (
      check.status === 'none' ||
      services === undefined ||
      check.account.id !== syncState.ownerOf(state)
    ) {
      accountStore.set({ status: 'expired' })
      return
    }
    const backend = services.backend(check.account.id)
    const engine = createSyncEngine({ backend, userId: check.account.id })
    scheduler = createSyncScheduler(
      { syncOnce: () => withSyncLock(() => engine.syncOnce()) },
      (result) => {
        finished(result, backend)
      },
      () => {
        accountStore.set({ status: 'syncing' })
      },
    )
    scheduler.start()
  }

  function finished(result: SyncResult, backend: SyncBackend): void {
    const serverNow = backend.serverNow()
    if (serverNow !== undefined) accountStore.set({ skewMs: Date.now() - serverNow })
    if (result.status === 'ok') accountStore.set({ status: 'synced' })
    else if (result.status === 'offline') accountStore.set({ status: 'offline' })
    else if (result.status === 'error') accountStore.set({ status: 'error' })
    else {
      // The scheduler has stopped itself; a later trigger may reconnect.
      disconnect()
      accountStore.set({ status: result.status === 'signed-out' ? 'expired' : 'error' })
    }
  }

  /** The session went away. Unless the user signed out, it has expired. */
  async function sessionEnded(): Promise<void> {
    const state = await syncState.getSyncState()
    if (!state.signedIn || disposed) return
    const check = await checkSession()
    if (check.status === 'active' && check.account.id === syncState.ownerOf(state)) return
    disconnect()
    // Nothing is removed: the link and what waits to be uploaded stay.
    accountStore.set({ status: 'expired' })
  }

  async function trigger(kind: 'back' | 'tick'): Promise<void> {
    if (disposed || !(await syncState.isSignedIn())) return
    if (scheduler === undefined) await connect()
    else if (kind === 'tick') scheduler.tick()
    else scheduler.online()
  }

  function listen(): void {
    const visible = () => document.visibilityState === 'visible'
    const onOnline = () => void trigger('back')
    const onOffline = () => {
      const { signedIn, status } = accountStore.get()
      if (signedIn && status !== 'expired') accountStore.set({ status: 'offline' })
    }
    const onVisibility = () => {
      if (visible()) void trigger('back')
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibility)
    const timer = setInterval(() => {
      if (visible()) void trigger('tick')
    }, intervalMs)
    cleanups.push(() => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(timer)
    })
  }

  function follow(state: Awaited<ReturnType<typeof syncState.getSyncState>>): void {
    const { signedIn, email, lastSyncAt } = state
    accountStore.set({ signedIn, email, lastSyncAt })
    if (!signedIn) {
      disconnect()
      accountStore.set({ status: 'idle', skewMs: undefined })
    }
  }

  async function begin(): Promise<void> {
    const state = await syncState.getSyncState()
    follow(state)
    // A sign-in that was never agreed to leaves a session behind: end it.
    if (!state.signedIn && sessionKeys().length > 0) await endSession()

    cleanups.push(
      watchSyncState((next) => {
        follow(next)
        if (next.signedIn && scheduler === undefined) void connect()
      }),
    )
    let known = new Set<string>()
    cleanups.push(
      watchOutbox((entries) => {
        accountStore.set({ pending: entries.length })
        const added = entries.some((entry) => !known.has(entry.rev))
        known = new Set(entries.map((entry) => entry.rev))
        if (added) scheduler?.localChange()
      }),
    )
    listen()
    await connect()
  }

  /** Drop this device's session, with or without the library and a network. */
  async function endSession(): Promise<void> {
    try {
      await (await remote()).auth.signOut()
    } catch {
      for (const key of sessionKeys()) localStorage.removeItem(key)
    }
  }

  async function complete(account: Account): Promise<void> {
    disconnect()
    if (!(await syncState.signIn(account))) {
      accountStore.set({ question: { kind: 'other-account', account } })
      return
    }
    verifying = false
    accountStore.set({ question: undefined, status: 'idle' })
    follow(await syncState.getSyncState())
    await connect()
  }

  return {
    start() {
      started ??= begin()
      return started
    },

    async sendCode(email) {
      await (await reach()).auth.sendCode(email)
    },

    async verifyCode(email, code) {
      const services = await reach()
      verifying = true
      let account: Account
      try {
        account = await services.auth.verifyCode(email, code)
      } catch (error) {
        verifying = false
        throw error
      }
      const state = await syncState.getSyncState()
      const owner = syncState.ownerOf(state)
      if (owner !== undefined && owner !== account.id) {
        accountStore.set({ question: { kind: 'other-account', account } })
      } else if (owner === undefined && (await hasOwnData())) {
        accountStore.set({ question: { kind: 'merge', account } })
      } else {
        await complete(account)
      }
    },

    async confirmMerge() {
      const { question } = accountStore.get()
      if (question?.kind === 'merge') await complete(question.account)
    },

    async replaceDeviceData() {
      const { question } = accountStore.get()
      if (question?.kind !== 'other-account') return
      disconnect()
      await withSyncLock(clearDevice)
      await complete(question.account)
    },

    async cancelSignIn() {
      if (accountStore.get().question === undefined) return
      accountStore.set({ question: undefined })
      await endSession()
      verifying = false
    },

    async syncNow() {
      if (!(await syncState.isSignedIn())) return false
      if (scheduler === undefined) await connect()
      if (scheduler === undefined) return false
      return (await scheduler.syncNow()).status === 'ok'
    },

    async signOut({ removeData }) {
      disconnect()
      // Written first: the session ending must not look like it expired.
      await withSyncLock(removeData ? clearDevice : syncState.signOut)
      follow(await syncState.getSyncState())
      await endSession()
    },

    async deleteCloudData() {
      const services = await reach()
      const state = await syncState.getSyncState()
      const check = await checkSession()
      if (check.status === 'offline') throw new AuthError('network')
      const owner = syncState.ownerOf(state)
      if (check.status !== 'active' || check.account.id !== owner) {
        throw new AuthError('unknown', 'Sign in again first.')
      }
      disconnect()
      try {
        await withSyncLock(async () => {
          await services.backend(check.account.id).deleteAll()
          // Or the next round would start uploading it all again.
          await syncState.unlink()
        })
      } catch (error) {
        await connect()
        throw error
      }
      follow(await syncState.getSyncState())
      await endSession()
    },

    dispose() {
      disposed = true
      disconnect()
      for (const cleanup of cleanups.splice(0)) cleanup()
      return withSyncLock(() => Promise.resolve())
    },
  }
}
