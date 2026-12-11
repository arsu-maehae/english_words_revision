import { db } from './db.ts'

/**
 * Empty every table. Call in beforeEach of tests that touch the database.
 * Requires an IndexedDB implementation (src/test-setup.ts loads fake-indexeddb).
 */
export async function resetDatabase(): Promise<void> {
  await db.open()
  await Promise.all(db.tables.map((table) => table.clear()))
}
