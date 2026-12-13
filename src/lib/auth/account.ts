/**
 * The account as the interface sees it. This module is in the initial bundle,
 * so it holds only the state and the way to the rest: the controller and the
 * Supabase library are fetched when an account is actually involved.
 */
import { useSyncExternalStore } from 'react'
import type { SyncBackend } from '../sync/backend.ts'
import { syncConfig } from '../sync/config.ts'
import { loadSync } from '../sync/loadSync.ts'
import type { Account, AuthBackend } from './authBackend.ts'
import type { AccountController } from './controller.ts'

/** The two services of the server. Tests pass fakes. */
export interface Remote {
  auth: AuthBackend
  backend(userId: string): SyncBackend
}

export type AccountStatus =
  /** Signed in, and not synced yet. */
  'idle' | 'syncing' | 'synced' | 'offline' | 'expired' | 'error'

/** A sign-in that has to be agreed to before it takes effect. */
export interface SignInQuestion {
  /** `merge`: this device's own data joins the account. */
  kind: 'merge' | 'other-account'
  account: Account
}

export interface AccountState {
  signedIn: boolean
  email: string | undefined
  status: AccountStatus
  lastSyncAt: number | undefined
  /** Changes waiting to be uploaded. */
  pending: number
  /** How far ahead of the server this device's clock is (ms). */
  skewMs: number | undefined
  question: SignInQuestion | undefined
}

const SIGNED_OUT: AccountState = {
  signedIn: false,
  email: undefined,
  status: 'idle',
  lastSyncAt: undefined,
  pending: 0,
  skewMs: undefined,
  question: undefined,
}

let state = SIGNED_OUT
const listeners = new Set<() => void>()

export const accountStore = {
  get: () => state,
  set: (patch: Partial<AccountState>): void => {
    const next = { ...state, ...patch }
    const changed = (Object.keys(next) as (keyof AccountState)[]).some(
      (key) => next[key] !== state[key],
    )
    if (!changed) return
    state = next
    for (const listener of listeners) listener()
  },
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export const useAccount = (): AccountState =>
  useSyncExternalStore(accountStore.subscribe, accountStore.get)

type LoadRemote = () => Promise<Remote>

/** Null when the build has no Supabase settings: then there are no accounts. */
function configuredRemote(): LoadRemote | null {
  const config = syncConfig()
  if (config === null) return null
  return async () => {
    const supabase = await loadSync(config)
    if (supabase === null) throw new Error('Sync is not configured.')
    const client = supabase.createSupabaseClient(config)
    return {
      auth: supabase.createSupabaseAuth(client),
      backend: (userId) => supabase.createSupabaseBackend(client, userId),
    }
  }
}

let loadRemote = configuredRemote()
let controller: Promise<AccountController> | undefined

export const accountAvailable = (): boolean => loadRemote !== null

/** The one controller of the app, started. */
export function loadAccount(): Promise<AccountController> {
  const remote = loadRemote
  if (remote === null) return Promise.reject(new Error('Sync is not configured.'))
  controller ??= import('./controller.ts')
    .then(async ({ createAccountController }) => {
      const created = createAccountController({ loadRemote: remote })
      await created.start()
      return created
    })
    .catch((error: unknown) => {
      controller = undefined
      throw error
    })
  return controller
}

/**
 * Before a restore while signed in: learn of newer changes and deletions first.
 * False when that did not work.
 */
export async function syncBeforeRestore(): Promise<boolean> {
  if (!accountAvailable()) return true
  try {
    return await (await loadAccount()).syncNow()
  } catch {
    return false
  }
}

/** Tests only: use these services, or none, and start from nothing. */
export async function setRemoteForTests(remote: LoadRemote | null): Promise<void> {
  const running = controller
  controller = undefined
  loadRemote = remote
  if (running !== undefined) await (await running).dispose()
  state = SIGNED_OUT
  for (const listener of listeners) listener()
}
