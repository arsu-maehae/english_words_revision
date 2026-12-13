/**
 * The part of the sync state the interface needs. It is in the initial bundle,
 * so it stays apart from the sync engine's own repository.
 */
import { db } from './db.ts'
import { getSyncState, SYNC_STATE_KEY } from './syncMeta.ts'

/** True while signed in: deleting then also deletes from the account. */
export async function isSignedIn(): Promise<boolean> {
  return (await getSyncState()).signedIn
}

/** Signing out keeps the account link: the data is still that account's. */
export function signOut(): Promise<void> {
  return db.transaction('rw', db.syncState, async () => {
    await db.syncState.put({ ...(await getSyncState()), key: SYNC_STATE_KEY, signedIn: false })
  })
}
