/** Types shared by the local sync bookkeeping and the sync engine. */

/** What a record is. The same list as the CHECK constraint in the SQL migration. */
export const SYNC_KINDS = [
  'card',
  'reviewLog',
  'customDeck',
  'wordEdit',
  'ignoredWord',
  'settings',
  'reset',
] as const
export type SyncKind = (typeof SYNC_KINDS)[number]

/**
 * What a reset erased: study progress (cards and review logs), or everything the
 * user made. It is the key of a `reset` record.
 */
export type ResetScope = 'progress' | 'everything'

/** One thing as it travels between devices and the server. */
export interface SyncRecord {
  kind: SyncKind
  key: string
  /** What last-writer-wins compares (epoch ms, from the device that wrote it). */
  updatedAt: number
  deleted: boolean
  /** The row without its `updatedAt`; empty when deleted. */
  data: Record<string, unknown>
}

/** A record that still has to be uploaded. The payload is read when it is sent. */
export interface OutboxEntry {
  kind: SyncKind
  key: string
  /** Changes on every write, so a write made during an upload isn't lost. */
  rev: string
}

/**
 * A deletion, remembered so that it can reach other devices. A row of kind
 * `reset` erases everything its scope covers that is not newer than it.
 */
export interface Tombstone {
  kind: SyncKind
  key: string
  /** Epoch ms. */
  deletedAt: number
}

/** The single row of sync state. */
export interface SyncState {
  key: 'sync'
  /** The account the local data is linked to. Absent: never linked. */
  userId?: string
  /**
   * The account that last signed in here and took this data on. It is set at
   * sign-in, before the first sync has linked anything.
   */
  accountId?: string
  /** Shown while signed in. Forgotten on sign-out. */
  email?: string
  /** False after signing out: deletions then stay on this device. */
  signedIn: boolean
  /** Where the next pull starts: a server timestamp, never the device clock. */
  cursor?: string
  /** When the last sync finished (epoch ms). */
  lastSyncAt?: number
}
