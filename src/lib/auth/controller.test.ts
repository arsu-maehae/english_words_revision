/** The account from end to end: real database, fake sign-in and fake server. */
import * as deckRepo from '../../db/deckRepo.ts'
import { db, settingsRepo } from '../../db/index.ts'
import * as ignoredRepo from '../../db/ignoredRepo.ts'
import { getSyncState } from '../../db/syncStateRepo.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import type { SyncRecord } from '../../types/sync.ts'
import { DEBOUNCE_MS } from '../sync/scheduler.ts'
import { accountStore, loadAccount, setRemoteForTests } from './account.ts'
import { createAccountController, type AccountController } from './controller.ts'
import { createTestRemote, type TestRemote } from './testRemote.ts'

const A = 'a@example.com'
const B = 'b@example.com'
let remote: TestRemote
let controller: AccountController

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  localStorage.clear()
  remote = createTestRemote()
  await setRemoteForTests(remote.load)
  controller = await loadAccount()
})
afterEach(async () => {
  await setRemoteForTests(null)
  vi.restoreAllMocks()
})

async function signIn(email: string, using: AccountController = controller): Promise<void> {
  await using.sendCode(email)
  await using.verifyCode(email, remote.auth.codeFor(email) ?? '')
}

const status = () => accountStore.get().status
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 8000, interval: 20 })
const untilStatus = (wanted: string) =>
  until(() => {
    expect(status()).toBe(wanted)
  })
const settled = () =>
  until(async () => {
    expect(status()).toBe('synced')
    expect(await db.outbox.count()).toBe(0)
  })

const held = (email: string) => remote.server.records(remote.idOf(email))
const keysOf = (records: SyncRecord[], kind: string) =>
  records.filter((r) => r.kind === kind && !r.deleted).map((r) => r.key)

const bDeck: SyncRecord = {
  kind: 'customDeck',
  key: 'b-deck',
  updatedAt: 5,
  deleted: false,
  data: { id: 'b-deck', name: 'B deck', description: '', wordIds: [], createdAt: 1 },
}
const deckNames = async () => (await deckRepo.getAllDecks()).map((deck) => deck.name)

describe('signing in', () => {
  it('signs a new device in without any question, and syncs at once', async () => {
    remote.server.put(remote.idOf(A), bDeck)
    await signIn(A)
    expect(accountStore.get().question).toBeUndefined()
    await settled()
    expect(accountStore.get()).toMatchObject({ signedIn: true, email: A })
    expect(await deckNames()).toEqual(['B deck'])
    expect(await getSyncState()).toMatchObject({ userId: remote.idOf(A), signedIn: true })
  })

  it('reports a wrong code and stays signed out', async () => {
    await controller.sendCode(A)
    await expect(controller.verifyCode(A, '000000')).rejects.toMatchObject({ kind: 'wrong-code' })
    expect((await getSyncState()).signedIn).toBe(false)
  })

  it('asks before combining the device’s own data, then merges both ways', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    remote.server.put(remote.idOf(A), bDeck)
    await signIn(A)
    expect(accountStore.get().question?.kind).toBe('merge')
    // Nothing has happened yet, even if something nudges the sync.
    window.dispatchEvent(new Event('online'))
    expect((await getSyncState()).signedIn).toBe(false)
    expect(keysOf(held(A), 'customDeck')).toEqual(['b-deck'])

    await controller.confirmMerge()
    await settled()
    expect((await deckNames()).sort()).toEqual(['B deck', 'Mine'])
    expect(keysOf(held(A), 'customDeck')).toHaveLength(2)
  })

  it('leaves everything as it was when the merge is refused', async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    await signIn(A)
    await controller.cancelSignIn()
    expect(accountStore.get()).toMatchObject({ signedIn: false, question: undefined })
    expect(remote.auth.current).toBeUndefined()
    expect(await deckNames()).toEqual(['Mine'])
    expect(await db.syncState.count()).toBe(0)
    expect(held(A)).toEqual([])
  })

  it('counts changed settings as the device’s own data', async () => {
    await settingsRepo.update({ newCardsPerDay: 7 })
    await signIn(A)
    expect(accountStore.get().question?.kind).toBe('merge')
  })

  it('takes the same account back without a question', async () => {
    await signIn(A)
    await settled()
    await controller.signOut({ removeData: false })
    await deckRepo.createDeck({ name: 'Made while signed out' })
    await signIn(A)
    expect(accountStore.get().question).toBeUndefined()
    await settled()
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
  })
})

describe('a different account', () => {
  async function aThenSignsOut() {
    await signIn(A)
    await settled()
    await deckRepo.createDeck({ name: 'A’s deck' })
    await ignoredRepo.ignore(['3000-cat'])
    await settled()
    await controller.signOut({ removeData: false })
    remote.server.put(remote.idOf(B), bDeck)
  }

  it('is never merged: the person is asked', async () => {
    await aThenSignsOut()
    await signIn(B)
    expect(accountStore.get().question?.kind).toBe('other-account')
    window.dispatchEvent(new Event('online'))
    await controller.syncNow()
    expect(keysOf(held(B), 'customDeck')).toEqual(['b-deck'])
    expect(keysOf(held(B), 'ignoredWord')).toEqual([])
    expect(await deckNames()).toEqual(['A’s deck'])
  })

  it('can be refused, which changes nothing', async () => {
    await aThenSignsOut()
    const before = await getSyncState()
    await signIn(B)
    await controller.cancelSignIn()
    expect(accountStore.get().signedIn).toBe(false)
    expect(remote.auth.current).toBeUndefined()
    expect(await getSyncState()).toEqual(before)
    expect(await deckNames()).toEqual(['A’s deck'])
  })

  it('can take the device over once its data is cleared, with nothing of A’s going up', async () => {
    await aThenSignsOut()
    await settingsRepo.update({ theme: 'dark' })
    const aBefore = held(A)
    await signIn(B)
    await controller.replaceDeviceData()
    await settled()
    expect(await getSyncState()).toMatchObject({ userId: remote.idOf(B), signedIn: true })
    expect(await deckNames()).toEqual(['B deck'])
    expect(await db.ignoredWords.count()).toBe(0)
    expect(held(B).map((r) => r.key)).toEqual(['b-deck'])
    expect(held(A)).toEqual(aBefore)
    // Theme belongs to the device.
    expect((await settingsRepo.get()).theme).toBe('dark')
  })

  it('clears without deleting from anyone when A’s session had expired', async () => {
    await signIn(A)
    await settled()
    await deckRepo.createDeck({ name: 'A’s deck' })
    await settled()
    remote.auth.expire()
    await untilStatus('expired')
    await signIn(B)
    expect(accountStore.get().question?.kind).toBe('other-account')
    await controller.replaceDeviceData()
    await settled()
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
    expect(held(B)).toEqual([])
    expect(await db.tombstones.count()).toBe(0)
  })

  it('is refused even before the first one ever synced', async () => {
    remote.client(remote.idOf(A)).offline = true
    await deckRepo.createDeck({ name: 'A’s deck' })
    await signIn(A)
    await controller.confirmMerge()
    await untilStatus('offline')
    await controller.signOut({ removeData: false })
    await signIn(B)
    expect(accountStore.get().question?.kind).toBe('other-account')
  })
})

describe('the session ending', () => {
  beforeEach(async () => {
    await signIn(A)
    await settled()
    await deckRepo.createDeck({ name: 'Mine' })
    await settled()
  })

  it('on expiry keeps the link and everything waiting, and says so', async () => {
    remote.auth.expire()
    await untilStatus('expired')
    expect(await getSyncState()).toMatchObject({ userId: remote.idOf(A), signedIn: true })
    expect(accountStore.get()).toMatchObject({ signedIn: true, email: A })

    // What is done now is kept for later, deletions included.
    const [deck] = await deckRepo.getAllDecks()
    await deckRepo.deleteDeck(deck?.id ?? '')
    await ignoredRepo.ignore(['3000-cat'])
    await until(() => {
      expect(accountStore.get().pending).toBe(2)
    })
    expect(await controller.syncNow()).toBe(false)
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
    expect(await db.outbox.count()).toBe(2)

    await signIn(A)
    expect(accountStore.get().question).toBeUndefined()
    await settled()
    expect(keysOf(held(A), 'customDeck')).toEqual([])
    expect(keysOf(held(A), 'ignoredWord')).toEqual(['3000-cat'])
  })

  it('is also an expiry when the server refuses the sync', async () => {
    remote.client(remote.idOf(A)).signedOut = true
    expect(await controller.syncNow()).toBe(false)
    expect(status()).toBe('expired')
    expect((await getSyncState()).signedIn).toBe(true)
  })

  it('on sign-out is not an expiry, and keeps the data', async () => {
    await controller.signOut({ removeData: false })
    expect(accountStore.get()).toMatchObject({ signedIn: false, status: 'idle', email: undefined })
    expect(await getSyncState()).toMatchObject({ userId: remote.idOf(A), signedIn: false })
    expect(remote.auth.signOuts).toBe(1)
    expect(await deckNames()).toEqual(['Mine'])
  })

  it('is not an expiry either when another tab signed out', async () => {
    // What the other tab does: the database first, then the session.
    await db.syncState.update('sync', { signedIn: false })
    remote.auth.expire()
    await until(() => {
      expect(accountStore.get().signedIn).toBe(false)
    })
    expect(status()).toBe('idle')
  })

  it('stops syncing after sign-out', async () => {
    const client = remote.client(remote.idOf(A))
    await controller.signOut({ removeData: false })
    const pushes = client.pushes.length
    await ignoredRepo.ignore(['3000-dog'])
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(await controller.syncNow()).toBe(false)
    expect(client.pushes).toHaveLength(pushes)
  })

  it('can remove the data from this device and leave the account as it is', async () => {
    await controller.signOut({ removeData: true })
    expect(await deckNames()).toEqual([])
    expect(await db.syncState.count()).toBe(0)
    expect(await db.outbox.count()).toBe(0)
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
    expect(remote.auth.current).toBeUndefined()
  })
})

describe('the triggers', () => {
  beforeEach(async () => {
    await signIn(A)
    await settled()
  })

  it('sends a local change a few seconds after it', async () => {
    const client = remote.client(remote.idOf(A))
    const pushes = client.pushes.length
    await ignoredRepo.ignore(['3000-cat'])
    expect(client.pushes).toHaveLength(pushes)
    await vi.waitFor(
      () => {
        expect(keysOf(held(A), 'ignoredWord')).toEqual(['3000-cat'])
      },
      { timeout: DEBOUNCE_MS + 4000, interval: 100 },
    )
  })

  it.each([
    ['the connection coming back', () => window.dispatchEvent(new Event('online'))],
    ['the tab being looked at', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('syncs on %s', async (_, happen) => {
    remote.server.put(remote.idOf(A), bDeck)
    happen()
    await until(async () => {
      expect(await deckNames()).toEqual(['B deck'])
    })
  })

  it('syncs every so often while the tab is visible', async () => {
    await setRemoteForTests(null)
    const frequent = createAccountController({ loadRemote: remote.load, intervalMs: 50 })
    await frequent.start()
    await untilStatus('synced')
    remote.server.put(remote.idOf(A), bDeck)
    await until(async () => {
      expect(await deckNames()).toEqual(['B deck'])
    })
    await frequent.dispose()
  })

  it('shows being offline, and catches up afterwards', async () => {
    const client = remote.client(remote.idOf(A))
    client.offline = true
    await ignoredRepo.ignore(['3000-cat'])
    expect(await controller.syncNow()).toBe(false)
    expect(status()).toBe('offline')
    client.offline = false
    window.dispatchEvent(new Event('online'))
    await settled()
    expect(keysOf(held(A), 'ignoredWord')).toEqual(['3000-cat'])
  })
})

describe('when the library cannot be fetched', () => {
  it('stays local, shows offline, and tries again later', async () => {
    await signIn(A)
    await settled()
    remote.loadFails = true
    await setRemoteForTests(remote.load)
    controller = await loadAccount()
    await untilStatus('offline')
    expect(accountStore.get().signedIn).toBe(true)
    await ignoredRepo.ignore(['3000-cat'])
    await expect(controller.sendCode(A)).rejects.toMatchObject({ kind: 'network' })

    remote.loadFails = false
    window.dispatchEvent(new Event('online'))
    await settled()
    expect(keysOf(held(A), 'ignoredWord')).toEqual(['3000-cat'])
  })

  it('can still sign out, removing the stored session', async () => {
    await signIn(A)
    await settled()
    remote.loadFails = true
    await setRemoteForTests(remote.load)
    controller = await loadAccount()
    localStorage.setItem('sb-ref-auth-token', 'a session')
    await controller.signOut({ removeData: false })
    expect(localStorage.getItem('sb-ref-auth-token')).toBeNull()
    expect((await getSyncState()).signedIn).toBe(false)
  })
})

describe('deleting the cloud data', () => {
  beforeEach(async () => {
    await deckRepo.createDeck({ name: 'Mine' })
    await signIn(A)
    await controller.confirmMerge()
    await settled()
  })

  it('empties the account, keeps the data here, and signs out', async () => {
    await controller.deleteCloudData()
    expect(held(A)).toEqual([])
    expect(await deckNames()).toEqual(['Mine'])
    expect(await db.syncState.count()).toBe(0)
    expect(accountStore.get().signedIn).toBe(false)
    expect(remote.auth.current).toBeUndefined()

    // Signing in again is a first sign-in again: it asks, then uploads.
    await signIn(A)
    expect(accountStore.get().question?.kind).toBe('merge')
    await controller.confirmMerge()
    await settled()
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
  })

  it('changes nothing when it fails', async () => {
    remote.client(remote.idOf(A)).offline = true
    await expect(controller.deleteCloudData()).rejects.toThrow()
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
    expect((await getSyncState()).signedIn).toBe(true)
  })

  it('needs a live session', async () => {
    remote.auth.expire()
    await untilStatus('expired')
    await expect(controller.deleteCloudData()).rejects.toThrow()
    expect(keysOf(held(A), 'customDeck')).toHaveLength(1)
  })
})

describe('the clock', () => {
  it('reports how far off it is', async () => {
    remote.client(remote.idOf(A)).clockSkew = 10 * 60_000
    await signIn(A)
    await settled()
    expect(Math.round((accountStore.get().skewMs ?? 0) / 60_000)).toBe(10)
  })
})
