/** What the sync engine needs from a server. */
import type { SyncRecord } from '../../types/sync.ts'

export interface PullResult {
  /** Changed after the cursor, oldest first. Empty once there is nothing more. */
  records: SyncRecord[]
  /** Where to continue: from the SERVER's clock. Opaque to the engine. */
  cursor: string | null
}

export interface SyncBackend {
  /**
   * Save records, replacing what has the same kind and key unless that is newer.
   * Sending the same records twice must be harmless.
   */
  push(records: readonly SyncRecord[]): Promise<void>
  /** One page of what changed. `null` starts from the beginning. */
  pull(cursor: string | null): Promise<PullResult>
  /** The server's time now, as far as the last answer tells it. */
  serverNow(): number | undefined
  /** Delete everything this account holds. */
  deleteAll(): Promise<void>
}

/** A failure the engine knows how to handle. Anything else is a plain error. */
export class SyncError extends Error {
  /** `offline`: try again later. `auth`: the user has to sign in again. */
  readonly kind: 'offline' | 'auth'

  constructor(kind: 'offline' | 'auth', message: string = kind) {
    super(message)
    this.name = 'SyncError'
    this.kind = kind
  }
}
