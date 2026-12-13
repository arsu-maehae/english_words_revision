/**
 * The part of the sync state the interface needs. It is in the initial bundle,
 * so it stays apart from the sync engine's own repository.
 */
import type { SyncState } from '../types/sync.ts'
import { db } from './db.ts'
import { getSyncState, SYNC_STATE_KEY } from './syncMeta.ts'

export { getSyncState }

/** True while signed in: deleting then also deletes from the account. */
export async function isSignedIn(): Promise<boolean> {
  return (await getSyncState()).signedIn
}

/** Whose data this device holds. Undefined: nobody's yet, so anyone may take it on. */
export const ownerOf = (state: SyncState): string | undefined => state.userId ?? state.accountId

/**
 * Note that this account has signed in. Returns false, and changes nothing, if
 * the data here belongs to a different one.
 */
export function signIn({ id, email }: { id: string; email: string }): Promise<boolean> {
  return db.transaction('rw', db.syncState, async () => {
    const state = await getSyncState()
    const owner = ownerOf(state)
    if (owner !== undefined && owner !== id) return false
    await db.syncState.put({
      ...state,
      key: SYNC_STATE_KEY,
      signedIn: true,
      accountId: id,
      email,
    })
    return true
  })
}

/** Signing out keeps the account link: the data is still that account's. */
export function signOut(): Promise<void> {
  return db.transaction('rw', db.syncState, async () => {
    const { email: _, ...state } = await getSyncState()
    await db.syncState.put({ ...state, key: SYNC_STATE_KEY, signedIn: false })
  })
}

/**
 * Forget the account altogether, as after its stored data has been deleted. The
 * data here stays and belongs to nobody, so a later sign-in merges it afresh.
 */
export function unlink(): Promise<void> {
  return db.transaction('rw', [db.syncState, db.outbox, db.tombstones], async () => {
    await db.syncState.clear()
    await db.outbox.clear()
    await db.tombstones.clear()
  })
}
