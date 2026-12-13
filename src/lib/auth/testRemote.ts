/** A server and sign-in service in memory, for tests of the account. */
import { createFakeServer, type FakeClient } from '../sync/fakeBackend.ts'
import type { Remote } from './account.ts'
import { createFakeAuth } from './fakeAuth.ts'

export function createTestRemote() {
  // Each code is asked for a minute after the last, so none is refused for haste.
  let clock = 0
  const auth = createFakeAuth({ now: () => (clock += 60_000) })
  const server = createFakeServer()
  const clients = new Map<string, FakeClient>()
  const client = (userId: string): FakeClient => {
    let found = clients.get(userId)
    if (found === undefined) clients.set(userId, (found = server.client(userId)))
    return found
  }
  const remote = {
    auth,
    server,
    client,
    /** The id the fake gives the account with this address. */
    idOf: (email: string) => `id-${email}`,
    /** As when the library can't be fetched. */
    loadFails: false,
    load: (): Promise<Remote> =>
      remote.loadFails
        ? Promise.reject(new TypeError('Failed to fetch dynamically imported module'))
        : Promise.resolve({ auth, backend: client }),
  }
  return remote
}

export type TestRemote = ReturnType<typeof createTestRemote>
