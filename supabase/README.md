# Supabase setup for cloud sync

Sync is optional. Without these steps the app works on one device, with no
account section at all.

## 1. Create the project

1. Sign in at <https://supabase.com/dashboard> and choose **New project**.
2. Pick a name, a region near you and a database password (keep it in a password
   manager; the app never needs it).

## 2. Create the table

Open **SQL Editor**, paste all of [`migrations/0001_init.sql`](migrations/0001_init.sql)
and run it once. It creates the `records` table, its triggers, Row Level Security
and the grants.

## 3. Check that users are kept apart

Still in the SQL Editor, paste all of [`tests/rls.sql`](tests/rls.sql) and run it.
It must finish with no error. It creates two temporary users, tries to read and
write across them, and rolls everything back. Run it again after any change to
the policies.

To see it for yourself in the app: sign in as one account and study a word, then
sign in as a second account in a private window. The second account must start
empty. The full checklist is in
[docs/sync-manual-test.md](../docs/sync-manual-test.md).

## 4. Email sign-in

People sign in with a code sent by email. In **Authentication**:

1. **Providers → Email** is enabled by default. Leave "Confirm email" on.
2. **SMTP:** set up your own server (Brevo, Resend, Postmark and others have free
   tiers). The built-in sender is for testing: it is limited to a couple of
   emails an hour and only writes to your team's addresses.
3. **Email templates:** both **Magic Link** and **Confirm signup** must contain
   the code, for example

   ```html
   <p>Your sign-in code: <strong>{{ .Token }}</strong></p>
   ```

   A new address gets the second, a known one the first. Leave links out: the app
   does not use them, and a mail scanner that follows one can use up the code.

4. The code's length and lifetime are settings of the Email provider. The app
   accepts any length.
5. **URL Configuration → Site URL:** the address of your copy of the app, such as
   `https://tickettriag.me/english_words_revision/`.

Anyone who can reach the app can create an account and store data in your
project. If it is only for you, create your account first and then turn off
**Allow new users to sign up**.

## 5. Give the app the address and the key

Find them under **Project Settings → Data API** (the _Project URL_) and
**Project Settings → API Keys** (the _publishable_ key, `sb_publishable_…`; on
older projects, the _anon_ key).

Both are public: they are built into the app that everyone downloads. What
protects the data is Row Level Security. **Never** use a secret key here, or any
key that bypasses Row Level Security.

**Local development:** copy `.env.example` to `.env.local` and fill in

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

**Deployed site:** in the GitHub repository, open **Settings → Secrets and
variables → Actions → Variables** (the _Variables_ tab, not Secrets) and add the
same two names with their values. The next deploy picks them up.

## Good to know

- **Free projects are paused after about a week of little activity.** Supabase
  emails a warning first; **Resume project** in the dashboard brings it back.
  While paused, the app keeps working on each device and syncs afterwards.
- Deleting a user in **Authentication → Users** deletes that user's rows too.
- Later schema changes go in new files (`migrations/0002_…`), never by editing
  `0001_init.sql` after it has been run.
