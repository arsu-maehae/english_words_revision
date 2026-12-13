# Supabase setup for cloud sync

Sync is optional. Without these steps the app works as before, on one device.
The sign-in screens are not built yet (Phase 9B): after these steps the server is
ready, and nothing in the app changes until 9B ships.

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

To see it for yourself once 9B ships: sign in as one account and study a word,
then sign in as a second account in a private window. The second account must
start empty.

## 4. Sign-in methods

In **Authentication**:

- **Providers → Email**: enabled by default. Leave "Confirm email" on. The
  built-in mail sender is rate-limited and meant for testing; add your own SMTP
  server if more than a few people will sign up.
- **URL Configuration**:
  - _Site URL_: `https://tickettriag.me/english_words_revision/`
  - _Redirect URLs_: add both
    - `https://tickettriag.me/english_words_revision/`
    - `http://localhost:5173/`

Anyone who can reach the app can create an account and store data in your
project. If it is only for you, create your account first and then turn off
**Allow new users to sign up**.

### Google (optional)

1. In Supabase, open **Authentication → Providers → Google** and copy the
   **Callback URL** shown there.
2. In the [Google Cloud console](https://console.cloud.google.com/), open
   **Google Auth Platform → Clients** and create a client of type **Web
   application**:
   - _Authorized JavaScript origins_: `https://tickettriag.me` and
     `http://localhost:5173`
   - _Authorized redirect URIs_: the callback URL from step 1
3. Put the client ID and client secret into the Supabase Google provider and
   enable it. The secret stays in Supabase; it never goes into this repository.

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
