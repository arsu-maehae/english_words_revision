# Vocab SRS

A flashcard app for learning English vocabulary with Thai meanings. It runs entirely in your browser, works offline, and uses spaced repetition to bring each word back just before you would forget it.

[![CI](https://github.com/arsu-maehae/english_words_revision/actions/workflows/ci.yml/badge.svg)](https://github.com/arsu-maehae/english_words_revision/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Live demo:** <https://tickettriag.me/english_words_revision/>

> **Notice about the Idiom word list.** The 800-expression Idiom deck is an own word list of common idioms. Its definitions, translations and examples are **AI-written and not verified by a human**, and may contain errors. It will be removed on request: please open an issue. See [Data and licensing](#data-and-licensing).
>
> **Notice about the One-Ielts word list.** The 302-word One-Ielts deck is the repository owner's own word list from IELTS reading practice. It is not from Interpass or any other third party. Its Thai meanings and its example sentences are **AI-written and not human-verified**, and may contain errors. See [Data and licensing](#data-and-licensing).
>
> **Notice about the IELTS C1 word list.** The 1,000-word IELTS C1 deck is **not covered by the MIT license**. The list is credited to **Interpass** ([interpass.in.th](https://interpass.in.th)), and this project is not affiliated with or endorsed by Interpass. Its Thai meanings are AI-assisted and **not human-verified**, and its example sentences are AI-written and **not human-verified**. It is included at the repository owner's own risk, and it will be removed on request: please open an issue. See [Data and licensing](#data-and-licensing).

![The back of a flashcard: the word, its Thai meaning, an example in both languages, and four rating buttons](docs/screenshots/review-card-back.png)

![The word panel in Browse: translation, editing, and study progress for both directions](docs/screenshots/browse-word-panel.png)

![The statistics page: today's answers, streaks, reviews per day and an activity calendar](docs/screenshots/stats.png)

_The statistics screenshot uses generated sample data, not anyone's real history._

## Features

**Study**

- Flashcards English → Thai, Thai → English, or both
- Four ratings (Again, Hard, Good, Easy), each showing when the card would come back
- Keyboard shortcuts (Space, 1–4, Ctrl/Cmd+Z), with multi-level undo
- Daily limits for new cards and reviews, and pronunciation through the browser's speech voices

**Vocabulary**

- Decks for every level of the Oxford 3000 and Oxford 5000, a 1,000-word IELTS C1 deck, a 302-word One-Ielts deck, an 800-expression Idiom deck, plus your own decks
- Search and filter all 8,023 entries (5,921 Oxford, 1,000 IELTS C1, 302 One-Ielts and 800 Idiom) by list, level, part of speech and status
- Correct a translation or an example, and export your corrections
- Ignore words you don't want to study, without losing their history

**Progress**

- Today's answers, streaks, reviews per day, an activity calendar and retention
- Cards by state, a forecast of upcoming reviews and progress per deck

**Your data**

- No account needed and no tracking: everything stays in this browser
- Optional sync between devices: sign in with a code sent by email and keep the same progress everywhere, still working offline ([how it works](docs/sync.md))
- Full backup to a JSON file, and restore that checks every row before replacing anything
- English and Thai interface, light and dark theme

**Offline**

- Installable as an app
- Works with no connection after the first visit
- A new version waits for you to press Reload, so it never interrupts a review

## How it works

**Spaced repetition.** Reviewing a word the day after you learn it helps; reviewing it again an hour later hardly does. After each card you say how well you remembered it, and the app chooses the next time to show it: minutes away for a word you missed, days or months away for one you know. A word you keep remembering comes back less and less often, so your time goes to the words you are about to lose.

**FSRS.** The timing comes from [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), a modern scheduling algorithm that estimates, for each card, how likely you are to remember it on any given day. You choose the target (90% by default) and it schedules the review for when your chance drops to that. The app never invents its own intervals.

**A day starts at 04:00.** "Today" runs from 4 a.m. to 4 a.m. local time, so studying at 1 a.m. still counts for the evening before.

**Cards appear when you need them.** The word lists are fixed reference data that the app downloads. A card is only written to your browser the first time you study a word; until then the word simply counts as new. Progress belongs to the word and direction, not to a deck, so a word in two decks is learned once.

**Daily limits are shared.** New cards (20 by default) and reviews (200) are limits for the whole day, not for each deck.

## Architecture

```mermaid
flowchart LR
  csv["data/raw/*.csv<br/>Oxford word lists"] --> build["npm run build:vocab<br/>+ data/overrides.json"]
  build --> vocab["vocab.json<br/>(static)"]
  batches["data/translations/done/<br/>translation batches"] --> tbuild["npm run translations:build"]
  tbuild --> th["translations.th.json<br/>(static)"]
  vocab --> app["React app"]
  th --> app
  app <--> idb[("IndexedDB<br/>your data only")]
```

The static files are built ahead of time, committed, and fetched by the app. IndexedDB holds only what belongs to you: cards, review logs, custom decks, settings, your word edits and ignored words (plus the bookkeeping for [sync](docs/sync.md)). The reasons behind the main choices are in [docs/decisions.md](docs/decisions.md).

| Folder               | What is in it                                                           |
| -------------------- | ----------------------------------------------------------------------- |
| `src/types/`         | Domain types                                                            |
| `src/db/`            | Dexie schema, migrations and repositories                               |
| `src/lib/`           | Pure business logic (queue, scheduling, statistics, backup), with tests |
| `src/features/`      | The pages: review, decks, browse, stats, settings                       |
| `src/components/`    | Shared UI, including the SVG charts                                     |
| `src/i18n/`          | English and Thai dictionaries                                           |
| `src/data/`          | Generated JSON that the app loads                                       |
| `scripts/`           | Data-processing scripts                                                 |
| `data/raw/`          | The original CSV files, never edited                                    |
| `data/translations/` | Translation guidelines and batches                                      |
| `data/reports/`      | Generated data-quality reports                                          |

## Tech stack

| Choice                                          | Why                                                                                                                                            |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| React 19, Vite 8, TypeScript (strict, no `any`) | A small static app with fast builds, and types that catch data mistakes                                                                        |
| Dexie over IndexedDB                            | Local-first: it works offline and needs no accounts or server. Dexie adds indexes, transactions and schema versions                            |
| ts-fsrs                                         | FSRS adapts to each card's difficulty and aims for a chosen recall rate. The older SM-2 grows intervals by a fixed rule and has no such target |
| Tailwind CSS 4                                  | Consistent spacing and dark mode without a separate stylesheet per component                                                                   |
| Hand-built SVG charts                           | A few simple charts don't justify a charting library, and these can be keyboard and screen-reader friendly                                     |
| React Router with hash routing                  | GitHub Pages serves every page without redirect tricks                                                                                         |
| vite-plugin-pwa (Workbox)                       | Offline support and installation from a few lines of configuration                                                                             |
| Vitest, React Testing Library, fake-indexeddb   | Fast tests that use the real database code, in memory                                                                                          |
| Supabase (optional)                             | Accounts and a Postgres table guarded by Row Level Security, with no server code of our own                                                    |

## Data pipeline

The two CSV files have 5,934 rows and could not be used as they were:

- **Cross-list overlaps:** 12 words appear with the same part of speech in both lists. The Oxford 3000 entry is kept.
- **Duplicate rows:** an extra "an" beside "a, an" is dropped.
- **Two senses under one spelling:** _ring_, _tear_ and _lie_ needed a sense note to tell their cards apart.
- **Source typos:** a stray capital ("Abolish"), and wrong parts of speech (_diplomatic_ as a noun, _produce_ "food grown" as a verb).

The fixes live in [`data/overrides.json`](data/overrides.json), each with a reason, so the raw files stay untouched and every change is visible. An override that matches no row fails the build. The result is **5,921 entries** (3,777 from the Oxford 3000, 2,144 from the Oxford 5000), listed with every flag in the [data-quality report](data/reports/vocab-report.md).

Every entry has a readable, stable id such as `3000-cat-n`. Your progress is stored against it, so ids never change once released.

**Data packs.** The IELTS C1, One-Ielts and Idiom lists are _packs_: extra vocabulary with its own ids, deck and list label, built from `data/local/<id>/` by `npm run build:vocab` into `src/data/local/<id>/pack.json`, which CI regenerates and checks like the Oxford data and the app loads next to it. They are kept apart from `vocab.json` and the Oxford counts above, because their licences differ (see below). One-Ielts and Idiom have no CEFR level, so their cards show none. A pack that is not listed as public stays on the machine that built it. See [docs/local-packs.md](docs/local-packs.md).

## Translations

The Thai meanings and example sentences were written with AI assistance (Claude), in batches of 100 words, following [written guidelines](data/translations/GUIDELINES.md). A script validates each batch and reports entries worth a second look.

**Coverage as of 13 December 2026:** all 5,921 entries (100%), from 60 batches. See the [translations report](data/reports/translations-report.md).

Each translation has a `verified` flag, and every generated one is `false` until a person has checked it.

## Reviewing translations

**1. Draw a sample.**

```bash
npm run translations:sample                                  # default seed, 20 per deck
npm run translations:sample -- --seed 7 --per-group 10
```

This writes `data/review/review-sample.md` (a working file, not committed): a random sample from each of the six decks, plus 30 words that list 2 or 3 meanings, where an example may show a later meaning than the first. Fill in the columns **Meaning OK?**, **Example OK?** and **Sounds natural?**. The same seed gives the same sheet. Words already verified are left out, and only they are replaced by others. A sheet with answers in it is not overwritten without `--force`.

**2. Correct the entries.**

1. In the app, open **Browse**, find the word and choose **Edit translation**. Fix what is wrong, and tick **I have checked this translation**. Tick it for correct entries too, so that they are not sampled again.
2. Press **Export my edits**.
3. Run `npm run translations:apply-edits -- path/to/edits.json`. It writes your corrections into the batches and rebuilds the translations file. Commit the result.

**3. Record the result** here, one line per review, as "N of M entries reviewed, E errors found, date".

No review recorded yet.

## Testing

```bash
npm test
```

1595 tests cover the business logic (queue building, scheduling, the 04:00 day boundary, statistics, backup validation), database migrations, sync (simulated devices merging random changes until they agree), sign-in and accounts (against stand-ins for the server), the integrity of the vocabulary and translation files, and the pages as a user would drive them. CI runs the suite twice, with `TZ=UTC` and `TZ=Asia/Bangkok`, because dates are where this kind of app breaks.

## Getting started

You need Node.js 24 or newer. `.nvmrc` holds the version CI uses, so `nvm use` picks it up.

```bash
git clone https://github.com/arsu-maehae/english_words_revision.git
cd english_words_revision
npm ci
npm run dev
```

The dev server prints its address, normally <http://localhost:5173/>.

To try the production build:

```bash
npm run build
npm run preview
```

Then open <http://localhost:4173/english_words_revision/>. The build is served under the repository's name, as on GitHub Pages; set `VITE_BASE` to host it somewhere else.

| Script                                       | What it does                                                 |
| -------------------------------------------- | ------------------------------------------------------------ |
| `npm run dev`                                | Start the dev server                                         |
| `npm run build`                              | Type-check and build for production into `dist/`             |
| `npm run preview`                            | Serve the production build locally                           |
| `npm test`                                   | Run the tests once                                           |
| `npm run test:watch`                         | Run the tests on every change                                |
| `npm run lint`                               | Lint with ESLint                                             |
| `npm run format`                             | Format with Prettier                                         |
| `npm run icons`                              | Regenerate the app icons in `public/` from `public/icon.svg` |
| `npm run build:vocab`                        | Rebuild `src/data/vocab.json` and its report from the CSVs   |
| `npm run translations:prepare`               | Write the next translation batches to fill in                |
| `npm run translations:build`                 | Validate the finished batches and merge them                 |
| `npm run translations:apply-edits -- <file>` | Put corrections exported from the app into the batches       |
| `npm run translations:sample`                | Write a sheet of translations for a person to check          |

Deployment is automatic: when CI passes on `main`, the [deploy workflow](.github/workflows/deploy.yml) publishes to GitHub Pages.

## Cloud sync (optional)

The app works fully without it. A build has an account section only when it is
given the address and publishable key of a Supabase project. To turn it on for
your own copy:

1. Create a free [Supabase](https://supabase.com) project.
2. In its SQL Editor, run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql), then [`supabase/tests/rls.sql`](supabase/tests/rls.sql), which checks that users cannot see each other's data and leaves nothing behind.
3. Set up your own SMTP server, and put `{{ .Token }}` in both the **Magic Link** and the **Confirm signup** email templates.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: in `.env.local` for development, and as repository **variables** (not secrets) under _Settings → Secrets and variables → Actions_ for the deployed site. Both are public values; never use a secret key.

Details are in [supabase/README.md](supabase/README.md), and a checklist for trying it on two devices in [docs/sync-manual-test.md](docs/sync-manual-test.md).

## Data and licensing

The **code** is under the [MIT license](LICENSE).

The **Oxford 3000 and Oxford 5000 word lists and their CEFR levels are © Oxford University Press**. They are included for educational use. This project is not affiliated with or endorsed by Oxford University Press, and the lists (the files in `data/raw/`, and the words and levels derived from them) are **not** covered by the MIT license. If you hold rights in this data and object to its use here, please open an issue and it will be removed.

The **IELTS C1 word list** (1,000 words, in `data/local/ielts/`, with the pack and report built from it) is credited to **Interpass** ([interpass.in.th](https://interpass.in.th)) and is **not covered by the MIT license**. This project is not affiliated with or endorsed by Interpass. Its **Thai meanings are AI-assisted and have not been verified by a person**, and may contain errors. Its **example sentences, in English and Thai, are AI-written and have not been verified by a person**. The repository owner included it at their own risk, and it **will be removed on request**: please open an issue. The same notice is in the app, under _Settings → About_.

The **One-Ielts word list** (302 words, in `data/local/ielts-reading/`, with the pack and report built from it) is the repository owner's **own word list** from IELTS reading practice. It is not from Interpass, Oxford University Press or any other third party. Its **Thai meanings and its example sentences, in English and Thai, are AI-written and have not been verified by a person**, and may contain errors. The same notice is in the app, under _Settings → About_.

The **Idiom word list** (800 expressions, in `data/local/idioms/`, with the pack and report built from it) is an **own word list of common idioms**. Its **definitions, translations and examples are AI-written and not verified by a human**, and may contain errors. If someone asks for its removal, the deck will be deleted: please open an issue. The same notice is in the app, under _Settings → About_.

The **Thai translations and example sentences** of the Oxford lists are AI-assisted original content, included under this repository's MIT license. They may contain errors.

## Known limitations and future improvements

- **Without sync, your browser holds the only copy.** The app asks the browser to keep its storage, but clearing site data erases it. Sign in to sync, or export a backup now and then.
- **Sync has [limits of its own](docs/sync.md#known-limitations):** for example, the later of two changes made apart wins, and synced data is not end-to-end encrypted.
- **Translations are unverified.** Every word has one, but none has been checked by a person yet.
- **The Thai interface text has been reviewed by one person at most** and may read unnaturally in places.
- **You cannot add your own words**, only group and edit the listed ones.
- **Pronunciation depends on the voices your device has**, and some need a connection.
- **The first load downloads the whole vocabulary** (about 150 kB of compressed data besides the code). Splitting it by level, or showing the page before it arrives, would make a first visit on a slow phone faster.
- **After some actions keyboard focus returns to the top of the page** (dismissing the welcome card, finishing a session). Moving it to the next useful control would help keyboard and screen-reader users.
