# Sync: manual test

What the automated tests cannot show: real emails, the real Supabase project,
its Row Level Security and two real devices. Tick each box, and note anything
that differs from **Expected**.

## Not yet run by hand

As of 13 December 2026 these sections have been skipped. Their behaviour is
covered by **automated tests only**, which use an in-memory server and a
stand-in for sign-in, so it has not been seen on a real project.

| Section                           | Automated tests                                                           |
| --------------------------------- | ------------------------------------------------------------------------- |
| 3. Changes on both while offline  | `src/lib/sync/engine.test.ts`                                             |
| 5. Reset                          | `src/lib/sync/engine.test.ts`, `src/db/syncMeta.test.ts`                  |
| 7. An expired session             | `src/lib/auth/controller.test.ts`, `AccountSection.test.tsx`              |
| 8. A second account on one device | `src/lib/auth/controller.test.ts`, `AccountSection.test.tsx`              |
| 9. Delete my cloud data           | `src/lib/auth/controller.test.ts`, `src/lib/sync/supabaseBackend.test.ts` |

## Before you start

- **Export a backup** of any study data you care about (Settings → Backup).
- Use **test addresses**, not your everyday account, until everything passes.
  Many mail providers deliver `you+a@example.com` and `you+b@example.com` to
  your own inbox, and Supabase treats them as two accounts.
- **Two devices** are two places with separate storage: two different browsers,
  or a normal and a private window, or a computer and a phone. Below they are
  **A** and **B**.
- To test before deploying, run `npm run dev` with `.env.local` filled in and
  open <http://localhost:5173/>. Repeat sections 1, 2 and 11 on the deployed
  site afterwards, with a phone.

## 0. Keeping users apart (Row Level Security)

- [ ] In Supabase → **SQL Editor**, paste all of
      [`supabase/tests/rls.sql`](../supabase/tests/rls.sql) and run it.

**Expected:** it finishes with no error ("Success. No rows returned"). A failed
check stops with `FAILED: …`: do not go on, and do not deploy.

**What the script writes, and whether it cleans up.** Inside one transaction it
adds two made-up users to `auth.users` (ids ending `…00a` and `…00b`, addresses
`rls-a@example.invalid` and `rls-b@example.invalid`) and a few rows to
`public.records`, then tries to read, change and delete across the two, and as a
signed-out visitor. It ends with `rollback`, so **none of it is kept**, and a
failure part way keeps nothing either, because nothing is ever committed. No
email is sent. The editor may ask you to confirm, because the script contains
`delete` and `update` statements; they run as the made-up user B and are meant to
touch nothing.

- [ ] Afterwards, **Authentication → Users** shows no `example.invalid` address.

## 1. Signing in

On A, open Settings → **Sync between devices**.

- [ ] Enter a new test address and press **Send code**.
      **Expected:** an email with a code (the _Confirm signup_ template) within a
      minute or so. **Send a new code** counts down from 60.
- [ ] Type a wrong code and press **Verify**.
      **Expected:** "That code is wrong or has expired."
- [ ] Paste or type the right code, with a space in the middle.
      **Expected:** signed in. If the device had study data, you are asked first:
      "Your progress on this device will be combined with your account."

> **This is the step that has never run for real.** The app uses the PKCE flow
> with a typed code. If a correct, fresh code is refused, stop and report the
> exact message and, from the browser's developer tools (Network tab), the
> status and body of the `verify` request. Do not change the flow to work around
> it.

- [ ] Sign out, then sign in again with the same address.
      **Expected:** an email from the _Magic Link_ template, also with a code.
- [ ] On a phone: after **Send code**, go to your mail app and come back.
      **Expected:** the code field is still there.

## 2. Study on A, see it on B

- [ ] On B, sign in with the same address.
- [ ] On A, study a few cards and ignore one word. Wait about ten seconds.
- [ ] On B, press **Sync now** (or switch to another tab and back).

**Expected:** B's Home shows the same numbers studied, the word is ignored, and
Stats shows the same reviews. The header cloud reads "Sync: up to date".

## 3. Changes on both while offline

- [ ] Sync both. Then take **both** offline (aeroplane mode, or developer tools →
      Network → Offline).
- [ ] On A: review a card, rating **Good**. Make a deck "From A".
- [ ] On B, afterwards: review **the same card**, rating **Again**. Make a deck
      "From B".
- [ ] **Expected while offline:** both apps work normally, show "Offline, will
      sync later" and count the changes waiting.
- [ ] Reconnect A, wait for "Synced", then reconnect B, then **Sync now** on A.

**Expected:** both have both decks; the card's history has **both** reviews; its
due date is the one from B's "Again" (the later of the two); nothing is waiting.

## 4. Deleting reaches the other device

- [ ] On A, delete the deck "From A". Wait, then **Sync now** on B.

**Expected:** the deck is gone on B. The words' progress is still there.

## 5. Reset

- [ ] On A, **Reset study progress** (Settings → Danger zone).
      **Expected:** the dialog says this also deletes from your account.
- [ ] Sync B.

**Expected:** B's cards and review history are gone too. Decks, edits, ignored
words and settings remain.

- [ ] Study one card on A and sync both. **Expected:** it stays on both.

## 6. Sign out

- [ ] On B: **Sign out**, leaving the box unticked.
      **Expected:** B keeps its data and shows the sign-in form. **A stays signed
      in** and syncs as before.
- [ ] Sign B in again, then **Sign out** with **Also remove study data from this
      device** ticked.
      **Expected:** B is empty, keeping its theme and language. A, and the
      account, are unchanged. Signing B in again brings everything back.

## 7. An expired session

With A signed in and synced:

- [ ] In the SQL Editor, end the account's sessions:

      ```sql
      delete from auth.sessions
      where user_id = (select id from auth.users where email = 'you+a@example.com');
      ```

- [ ] In A's developer tools → Application → Local storage, open the
      `sb-…-auth-token` entry, change `expires_at` to `1`, and reload. (Without
      this the old access token stays good for up to an hour.)

**Expected:** "Session expired, sign in again", with your address filled in. All
study data is there.

- [ ] Study a card and delete a deck. **Expected:** both work, and the count of
      waiting changes goes up.
- [ ] Sign in again. **Expected:** "Synced", nothing waiting, and B receives the
      review and the deletion.

## 8. A second account on one device

- [ ] On B, signed in as the first account, sign out (keep the data).
- [ ] Sign in with `you+b@example.com`.

**Expected:** "This device has another account's data". The other address is not
shown. **Clear this device and sign in** is disabled.

- [ ] Press **Stay signed out**. **Expected:** nothing changes, and in Supabase →
      Table editor → `records` there are no rows for the second account.
- [ ] Sign in as the second account again, **Download backup**, then **Clear this
      device and sign in**.

**Expected:** a backup file is saved; B is empty apart from the second account's
data (none, for a new one); the first account still has everything (check on A).

## 9. Delete my cloud data

Use the second account, or a test account you can lose. Sign other devices out
first.

- [ ] Study something and sync. Press **Delete my cloud data**.
      **Expected:** the button stays disabled until you type `DELETE`.
- [ ] Confirm.

**Expected:** "Cloud data deleted. You are signed out." The data is still on the
device. In the Table editor the account has **no** rows, and the other account's
rows are untouched. Under **Authentication → Users** the login account is still
there.

- [ ] Sign in again. **Expected:** asked to combine, then everything uploads.

## 10. A wrong clock

- [ ] Set A's clock 10 minutes ahead and press **Sync now**.
      **Expected:** a warning that the clock is off by about 10 minutes.
- [ ] Set it back to automatic and sync. **Expected:** the warning goes.

## 11. Installed app, offline

On a phone, with the deployed site installed and signed in:

- [ ] Open it once while online, close it, turn on aeroplane mode and open it.
      **Expected:** it starts, studying works, "Offline, will sync later".
- [ ] Turn aeroplane mode off. **Expected:** "Synced" shortly, without reloading.
- [ ] While studying with a connection, **Expected:** answering a card is as
      quick as before signing in.

## When you are done

- [ ] In **Authentication → Users**, delete the test accounts (their rows go with
      them).
- [ ] If the app is only for you: create your own account first, then turn off
      **Allow new users to sign up**.
