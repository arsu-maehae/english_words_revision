# Cloud sync

Optional sync of study progress between devices. The app stays local-first:
IndexedDB is the source of truth, reads never wait for the network, and
everything works signed out and offline.

## Running without a backend

Do nothing. Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` there are
no requests to any server, no account section, and the Supabase library is never
loaded (`src/noNetwork.test.tsx` holds the app to this). To set a backend up,
follow [supabase/README.md](../supabase/README.md). To check one, follow
[sync-manual-test.md](sync-manual-test.md).

## Architecture

```mermaid
flowchart LR
  ui["pages"] --> repos["repositories<br/>(src/db)"]
  repos -->|"one transaction"| data[("data tables")]
  repos -->|"one transaction"| meta[("outbox, tombstones,<br/>syncState")]
  account["account controller<br/>(src/lib/auth)"] --> engine
  account --> auth{{"AuthBackend<br/>email code"}}
  engine["sync engine<br/>(src/lib/sync)"] --> syncRepo["syncRepo"]
  syncRepo --> data
  syncRepo --> meta
  engine --> backend{{"SyncBackend<br/>push / pull"}}
  backend --> supabase[("Supabase<br/>records table")]
  backend -.->|tests| fake["in-memory fake"]
  auth --> supabase
  auth -.->|tests| fake
```

- Every synced row has `updatedAt`. A review log also has
  `syncId = cardId@reviewedAt`, so the same review has the same key everywhere,
  even when a backup carried it to a second device.
- The server holds one table of **records**: `(user, kind, key)`, the row as
  JSON, the device's `updatedAt`, a deleted flag and the server's own time.
- One round (`syncOnce`): pull what changed since the cursor, merge it, then
  push the outbox in batches of 500. Pulled records are applied 200 at a time, so
  that a review answer never waits long for the database, and the cursor moves
  with the last of them. Nothing pulled is queued again, so there is no echo.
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

| Trigger                                  | Detail                            |
| ---------------------------------------- | --------------------------------- |
| Right after sign-in                      | at once                           |
| App start, signed in                     | at once                           |
| A change on this device                  | 5 s after the last one            |
| The connection returns, the tab is shown | at once, ending any pause         |
| Every 5 minutes while the tab is visible | unless a retry is already waiting |
| Before restoring a backup                | so that newer changes are known   |
| **Sync now** / **Try again**             | at once                           |

Only one round runs at a time, across tabs too where the browser has Web Locks.
After a failure it waits 30 s, doubling up to 15 minutes. It stops on sign-out
and when the session ends. A request with no answer is given up after 30 s. Sync
runs in the background and no screen waits for it.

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
- **Last writer wins** uses the device's clock.

Each round estimates how far the device is from the server, from the `Date`
header of the data API's answers. More than two minutes off, and the account
section warns. Nothing is uploaded dated later than the server's time plus one
minute: later stamps are moved back, on the device as well as in the upload,
keeping their order (so that study done after a reset stays after it). A device
running **slow** is not corrected: its changes lose against ones made before
them. A device that writes over something it has already seen is always dated
later than it, so skew only affects changes made without knowing of each other.

## Accounts

### Signing in

A code by email, typed into the app. There are no links to follow: an installed
app keeps its storage apart from the browser's, so a link would sign in the
wrong one.

- `signInWithOtp({ email })`, then `verifyOtp({ email, token, type: 'email' })`.
  A new address gets the _Confirm signup_ email and a known one the _Magic Link_
  email, so both templates need `{{ .Token }}`.
- The client uses the PKCE flow. The auth server accepts a code requested that
  way.
- The code field takes digits of any length (the length is a Supabase setting)
  and ignores spaces. Supabase decides whether it is valid.
- A new code can be asked for after 60 seconds. The pending address is kept in
  localStorage for an hour, so a phone that reloads the app while its owner
  reads the email still shows the code field.

### Whose data it is

`syncState` remembers the account that took this device's data on.

| Who signs in                                | What happens                                |
| ------------------------------------------- | ------------------------------------------- |
| Anyone, on a device with no data of its own | Signed in                                   |
| Anyone, on a device with data never linked  | Asked first, then merged                    |
| The same account again                      | Signed in                                   |
| A different account                         | **Never merged.** Back up and clear, or not |

The check is made at sign-in, again when the sign-in is recorded, and by the
engine before it touches anything.

### Signed out, or expired

`syncState.signedIn` is the truth, shared by every tab, and only signing out
makes it false, before the session is dropped. So a session that ends while it
is still true has **expired** (a rejected refresh, or ended elsewhere): the app
says "Session expired", keeps the link and everything waiting to be uploaded,
and goes on recording deletions. Signing in again sends it all.

**Sign out** ends this device's session only (`scope: 'local'`). It keeps the
study data unless "Also remove study data from this device" is ticked, which
clears this device and deletes nothing from the account.

**Delete my cloud data** removes every row the account stores, unlinks this
device and signs it out. The data on the device stays. Other devices that are
still signed in keep their copies and will upload their newer changes, so sign
them out first.

### Removing a login account

Deleting cloud data does not remove the login account: its email address stays
in Supabase Auth, and the app cannot remove it (that needs a key that must never
be in a browser).

- **If you use the app:** open a request on the project's
  [GitHub Issues](https://github.com/arsu-maehae/english_words_revision/issues)
  page. Issues are public, so **do not write your email address there**: the
  maintainer answers and agrees with you how to confirm privately which account
  is yours. A fork should point the link in `AccountDialogs.tsx` at its own
  repository.
- **If you run it:** in Supabase, open **Authentication → Users**, find the
  address and choose **Delete user**. Any rows left are deleted with it.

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

The app says this under **About**. Stored on the server, per account: card progress, review history, custom decks,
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
- A device left open and untouched learns of other devices' changes within five
  minutes, not at once.
- The first sign-in on a device that already has data is applied in one
  transaction, so that it happens completely or not at all. An answer given
  during that moment waits for it.
- A first sign-in downloads the whole account into memory before saving it.
- If the Supabase library cannot be fetched, the app stays local and tries again
  later. This was checked in Chrome; another browser may need a reload.
- While one tab is asking about a sign-in, opening Settings in another ends that
  sign-in. Sign in again.
- A record the app cannot read (damaged, or a new kind from a newer version) is
  skipped and not asked for again. A version that adds a kind must reset the
  cursor.
- One record may be at most 512 KB. A batch holding a larger one is refused as a
  whole.
- **Free Supabase projects pause after about a week of little activity.** The app
  keeps working locally and syncs when the project is resumed.
- The automated tests use an in-memory server and a stand-in for sign-in. What
  only a real project can show is in [sync-manual-test.md](sync-manual-test.md).
  Its offline, reset, expired-session, second-account and delete-cloud-data
  checks (sections 3, 5, 7, 8 and 9) have not been run by hand: they are covered
  by automated tests only.
