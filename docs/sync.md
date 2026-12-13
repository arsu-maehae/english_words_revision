# Cloud sync

Optional sync of study progress between devices. The app stays local-first:
IndexedDB is the source of truth, reads never wait for the network, and
everything works signed out and offline.

**Status:** the data layer, merge rules, engine and server setup exist (Phase 9A).
Sign-in and sync screens are not built yet (Phase 9B), so the shipped app does
not sync.

## Running without a backend

Do nothing. Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` there are
no requests to any server, no sign-in, and the Supabase library is never loaded
(`src/noNetwork.test.tsx` holds the app to this). To set a backend up, follow
[supabase/README.md](../supabase/README.md).

## Architecture

```mermaid
flowchart LR
  ui["pages"] --> repos["repositories<br/>(src/db)"]
  repos -->|"one transaction"| data[("data tables")]
  repos -->|"one transaction"| meta[("outbox, tombstones,<br/>syncState")]
  engine["sync engine<br/>(src/lib/sync)"] --> syncRepo["syncRepo"]
  syncRepo --> data
  syncRepo --> meta
  engine --> backend{{"SyncBackend<br/>push / pull"}}
  backend --> supabase[("Supabase<br/>records table")]
  backend -.->|tests| fake["in-memory fake"]
```

- Every synced row has `updatedAt`. A review log also has
  `syncId = cardId@reviewedAt`, so the same review has the same key everywhere,
  even when a backup carried it to a second device.
- The server holds one table of **records**: `(user, kind, key)`, the row as
  JSON, the device's `updatedAt`, a deleted flag and the server's own time.
- One round (`syncOnce`): pull what changed since the cursor, merge it in pages
  (each saved together with the new cursor), then push the outbox in batches of 500. Nothing pulled is queued again, so there is no echo.
- A round can stop anywhere. Unsent entries stay queued, and applying or sending
  the same record twice changes nothing.
- The result is `ok`, `offline`, `signed-out`, `other-account` or `error`.

### What to upload: an outbox, not dirty flags

`outbox` holds one `(kind, key)` per record still to send, and `tombstones`
holds deletions. The alternative was a `dirty` flag (and `deletedAt`) on every
row. The outbox was chosen because:

- A deleted row is gone. Flags would mean keeping it, and teaching every read in
  the app to skip deleted rows.
- Finding pending work is reading a small table. IndexedDB cannot even index a
  boolean.
- An entry gets a new `rev` on every write, so a change made while a push is in
  flight is not lost when the push is acknowledged.
- Rows, domain types and backup files stay as they were.

The cost is that every write must remember to note itself. So only the
repositories write (lint enforces it), and they do it through one module,
`src/db/syncMeta.ts`, inside the same transaction as the change.

A device that was never linked keeps neither list. Linking queues everything it
holds.

### When to sync

`createSyncScheduler` implements the triggers; 9B connects them: app start,
local changes (5 s debounce, for instance from a live query on the outbox size),
the browser's `online` event and a "Sync now" button. After a failure it waits
30 s, doubling up to 15 minutes. A lost session or another account's data stops
it.

## Merge rules

"Later" means the larger `updatedAt`. All rules are one total order
(`src/lib/sync/merge.ts`), so devices agree whatever order they meet versions in.

| Data                    | Same record when           | Which version stays                                                                               |
| ----------------------- | -------------------------- | ------------------------------------------------------------------------------------------------- |
| Review log              | `cardId@reviewedAt`        | All are kept (union). A conflict never removes a log; only undo, reset or delete all do           |
| Card                    | word + direction           | The later one. Tie: a deletion, then more `reps`, then a fixed comparison of the content          |
| Custom deck             | deck id                    | The later one; a deletion wins a tie. A deletion beats an older edit and loses to a newer one     |
| Word edit               | word id                    | As for decks                                                                                      |
| Ignored word            | word id                    | As for decks                                                                                      |
| Settings                | the one row                | The later one, **synced fields only**                                                             |
| Reset marker            | `progress` or `everything` | Latest time. Erases the covered records that are not later than it, wherever they turn up         |
| First sign-in           | everything                 | **Always merge.** Deletions and resets already in the account do not remove the device's own rows |
| Restore while signed in | everything                 | Merge: the later version stays, and rows deleted since the backup come back                       |

There is no "replace the account" or "replace this device" mode.

### Settings

Synced: `newCardsPerDay`, `maxReviewsPerDay`, `desiredRetention`, `directions`.

**Never synced, they belong to the device:** `theme`, `uiLanguage`,
`lastBackupAt`, `backupReminderDismissedAt`, `welcomeDismissedAt`.

### Deleting while signed in

"Reset study progress" and "Delete all my data" leave a tombstone for every
record and a **reset marker** with the time. The marker covers what the resetting
device never saw, such as reviews another device made offline. The dialogs say
that the account is affected. "Delete all" also sends the default settings.

Signed out, both only clear this device. After a reset the next sign-in reads
the account again; after "delete all" or a restore the device is no longer
linked, and the next sign-in merges.

## Conflict examples

- **Same card reviewed on two offline devices.** Phone at 09:00 rates it Good,
  laptop at 09:05 rates it Again. After syncing, both reviews are in the history
  and both devices show the laptop's schedule. The phone's answer does not feed
  into that schedule.
- **Deck renamed on one, deleted on the other.** Whichever happened later wins.
  A rename after the deletion brings the deck back.
- **Word ignored on one, un-ignored on the other.** The later action wins.
- **Reset on the phone, laptop offline.** The laptop's earlier reviews are erased
  when it syncs. Reviews it makes after the reset (by its clock) survive.
- **Settings changed on both.** The later change replaces all four synced
  settings; they are one record.

## Clock skew

Two clocks are involved:

- The **cursor** uses the server's time, assigned in commit order. A wrong device
  clock can never make a device miss a change.
- **Last writer wins** uses the device's clock. A device running ten minutes fast
  wins over changes made up to ten minutes after its own. A device that writes
  over something it has already seen is always dated later than it, so this only
  affects changes made without knowing of each other. A clock set far in the
  future makes its records hard to override until real time catches up.

## Sign-in flow (requirements for 9B)

- Use the **PKCE** flow (`flowType: 'pkce'`, already set). The default implicit
  flow returns tokens in the URL fragment, which this app uses for its routes.
- The provider returns to the app's address with `?code=…`, before the `#`.
  `detectSessionInUrl` exchanges it on load. Wait for that, then remove the
  query with `history.replaceState`, keeping the hash.
- Handle `?error=…` and `?error_description=…` the same way, and show a message.
- `redirectTo` must be the app's own address (origin plus base path) and be
  listed in Supabase.
- A code works once, for five minutes, in the browser that asked for it. An email
  link opened elsewhere fails: say so, and offer to send another.
- Call `syncStateRepo.signOut()` on sign-out. An expired session is not a sign-out.
- Offer a choice when `syncOnce` returns `other-account`.
- Sync before restoring a backup, so that newer deletions are known.
- The adapter and the engine's chunks load on demand. The Supabase chunk is left
  out of the offline cache, so handle a failed import.
- Test once against a real project: sign in, two devices, a second account.

## Security

- **The key in the app is public by design.** Anyone can read it from the built
  files. It only says which project is being called.
- **Row Level Security is the protection.** Each policy allows a signed-in user
  their own rows and nothing else; signed-out callers have no grant at all. A
  trigger sets the owner of a new row, whatever the request says.
  [supabase/tests/rls.sql](../supabase/tests/rls.sql) proves it.
- No server code of our own, and no key that bypasses Row Level Security exists
  in the client or the repository.
- What the server receives is checked again on each device before it is stored.
- Data is encrypted in transit and at rest by Supabase, but **not end to end**:
  the project owner can read it.

## Privacy

Stored on the server, per account: card progress, review history, custom decks,
word edits, ignored words and the four synced settings. Nothing else: no names,
no analytics, no device identifiers. The only personal detail is the email
address of the account itself, held by Supabase Auth.

A deleted record stays as a tombstone holding only its kind and key (a word id or
deck id), so that other devices learn of the deletion. Removing the account in
Supabase removes everything.

## Known limitations

- Two offline reviews of one card: both are logged, only the later schedules.
- Last writer wins per record: two edits to different words of one deck do not
  combine, and the later deck wins.
- Two decks with the same name made on different devices both appear.
- Accuracy depends on device clocks (above).
- A review session works with the cards it loaded when it opened. A change that
  arrives during it can be overwritten by the next answer for that card.
- One device's data belongs to one account. Syncing it to another is refused.
- A record the app cannot read (damaged, or a new kind from a newer version) is
  skipped and not asked for again. A version that adds a kind must reset the
  cursor.
- One record may be at most 512 KB. A batch holding a larger one is refused as a
  whole.
- A first sign-in downloads the whole account into memory before saving it, so
  that it happens completely or not at all.
- **Free Supabase projects pause after about a week of little activity.** The app
  keeps working locally and syncs when the project is resumed.
- The SQL has been run against an in-process Postgres with Supabase's sign-in
  stubbed, and the adapter against a replaced network. Neither has met a real
  Supabase project yet.
