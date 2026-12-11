import * as settingsRepo from './settingsRepo.ts'
import { db } from './db.ts'

/**
 * Ask the browser not to evict our data under storage pressure. Best effort:
 * unsupported or refused is fine, so this never throws.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    const storage = (navigator as { storage?: StorageManager }).storage
    if (storage === undefined || typeof storage.persist !== 'function') return false
    return await storage.persist()
  } catch {
    return false
  }
}

/**
 * Run once at startup: open IndexedDB, create the settings row on first
 * launch, and request persistent storage. Rejects if IndexedDB is unusable
 * (e.g. some private-browsing modes), so the app can show a friendly message.
 */
export async function initDatabase(): Promise<void> {
  await db.open()
  await settingsRepo.ensure()
  void requestPersistentStorage()
}
