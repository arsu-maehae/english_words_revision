import { db } from './db.ts'

/**
 * Empty every table. Call in beforeEach of tests that touch the database.
 * Requires an IndexedDB implementation (src/test-setup.ts loads fake-indexeddb).
 */
export async function resetDatabase(): Promise<void> {
  await db.open()
  await Promise.all(db.tables.map((table) => table.clear()))
}

/** As if this device had signed in as `user-1` (and, if asked, signed out again). */
export async function linkDevice(signedIn = true): Promise<void> {
  await db.syncState.put({ key: 'sync', userId: 'user-1', signedIn })
}
