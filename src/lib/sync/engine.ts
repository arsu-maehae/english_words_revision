/**
 * One round of sync: pull what changed, merge it, then push what is waiting.
 * Every step is saved as it happens, so a round that stops half way is simply
 * continued by the next one.
 */
import {
  acknowledge,
  applyRemote,
  getState,
  joinAccount,
  link,
  markSynced,
  pendingEntries,
  recordsFor,
} from '../../db/syncRepo.ts'
import type { SyncRecord } from '../../types/sync.ts'
import { SyncError, type PullResult, type SyncBackend } from './backend.ts'

export const PUSH_BATCH = 500

export type SyncStatus =
  | 'ok'
  /** No connection. Nothing is lost: it stays queued. */
  | 'offline'
  /** The session is gone: the user has to sign in again. */
  | 'signed-out'
  /** The data on this device belongs to a different account. Nothing was done. */
  | 'other-account'
  | 'error'

export interface SyncResult {
  status: SyncStatus
  /** Records received and sent. */
  pulled: number
  pushed: number
  /** Set when the status is `error`. */
  error?: unknown
}

export interface SyncEngine {
  /** Never rejects. A call made while a round is running joins it. */
  syncOnce(): Promise<SyncResult>
}

const statusOf = (error: unknown): SyncStatus => {
  if (!(error instanceof SyncError)) return 'error'
  return error.kind === 'offline' ? 'offline' : 'signed-out'
}

export function createSyncEngine({
  backend,
  userId,
}: {
  backend: SyncBackend
  userId: string
}): SyncEngine {
  let running: Promise<SyncResult> | undefined

  /** What changed after `cursor`, ending with the empty page that says so. */
  async function* pages(cursor: string | null): AsyncGenerator<PullResult> {
    for (;;) {
      const page = await backend.pull(cursor)
      yield page
      if (page.records.length === 0 || page.cursor === cursor) return
      cursor = page.cursor
    }
  }

  async function run(): Promise<SyncResult> {
    let pulled = 0
    let pushed = 0
    const done = (status: SyncStatus, error?: unknown): SyncResult => ({
      status,
      pulled,
      pushed,
      ...(error === undefined ? {} : { error }),
    })
    try {
      const state = await getState()
      if (state.userId !== undefined && state.userId !== userId) return done('other-account')

      if (state.userId === undefined) {
        // The first sign-in reads the whole account before touching anything.
        const account: SyncRecord[] = []
        let cursor: string | null = null
        for await (const page of pages(cursor)) {
          account.push(...page.records)
          cursor = page.cursor
        }
        if (!(await joinAccount(userId, account, cursor))) return done('other-account')
        pulled = account.length
      } else {
        let linked = false
        for await (const page of pages(state.cursor ?? null)) {
          // Signed in again only once the server has accepted the session.
          if (!linked && !(await link(userId))) return done('other-account')
          linked = true
          if (page.records.length === 0) continue
          await applyRemote(page.records, page.cursor)
          pulled += page.records.length
        }
      }

      const pending = await pendingEntries()
      // Reset markers go last: other devices then apply the deletions first.
      const ordered = [
        ...pending.filter((entry) => entry.kind !== 'reset'),
        ...pending.filter((entry) => entry.kind === 'reset'),
      ]
      for (let from = 0; from < ordered.length; from += PUSH_BATCH) {
        const batch = ordered.slice(from, from + PUSH_BATCH)
        const records = await recordsFor(batch)
        if (records.length > 0) await backend.push(records)
        pushed += records.length
        await acknowledge(batch)
      }
      await markSynced(Date.now())
      return done('ok')
    } catch (error) {
      return statusOf(error) === 'error' ? done('error', error) : done(statusOf(error))
    }
  }

  return {
    syncOnce() {
      running ??= run().finally(() => {
        running = undefined
      })
      return running
    },
  }
}
