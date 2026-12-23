# Project rules

Vocab SRS: an Anki-style flashcard web app for learning English vocabulary (Oxford 3000 + Oxford 5000) with Thai translations.

## Roadmap (source of truth for phase numbers)

0 Setup ✅ | 1 Data pipeline ✅ | 2 Database + app shell ✅ | 3 Thai translations ✅ | 4 Review screen (+ i18n, day boundary, schema v2) ✅ | 5 Decks, browse, word editing ✅ | 6 Stats + settings + backup ✅ | 7 Deploy, PWA, README ✅ | 9 Cloud sync ✅

## Architecture

- **Local-first.** All user data lives in IndexedDB via Dexie, which is the source of truth: reads never wait for the network and the app works fully without an account.
- **Cloud sync is optional** (`docs/sync.md`): Supabase, only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set. Reach it only through `loadSync()`, never a static import, so unconfigured and signed-out users load nothing. No server code of our own, and only public keys in the client and the repo. A schema change on the server is a new file in `supabase/migrations/`, and a new record kind also needs `SYNC_KINDS`, the SQL check and a cursor reset.
- **Accounts** (`src/lib/auth`): `account.ts` is in the initial bundle and holds only state; the controller and Supabase load on demand. `syncState.signedIn` is the truth, and only sign-out makes it false, BEFORE ending the session (otherwise it reads as an expiry). Another account's data is never merged. Tests use `setRemoteForTests(createTestRemote().load)`; no test may reach a real project.
- **Spaced repetition uses `ts-fsrs`.** Never write a custom scheduling algorithm.
- **Pages other than Home are lazy-loaded** (`App.tsx`), each behind `PageBoundary`. Keep heavy code out of what Home imports.
- **The app runs on a hash data router** (`createAppRouter` in `src/router.tsx`), because the word panel uses `useBlocker` to guard unsaved edits. Tests that render such pages use `TestRouter` (`src/test-router.tsx`), not `MemoryRouter`.
- **Redundant word edits are deleted on load** (`isRedundantEdit`): once an edit matches the shipped translation in every field it sets, it goes.
- **Strict TypeScript, no `any`.** Domain types live in `src/types`.
- **The app must also run on plain HTTP** (a phone opening the dev server). Ids come from `newId()` (`src/lib/id`), never `crypto.randomUUID` directly; guard any other secure-context-only API.
- **No write fails silently.** Forms show their own message; a one-click write ends in `.catch(reportWriteError)` (`src/components/writeError.ts`).
- **Business logic lives in `src/lib` as pure functions with unit tests.** Components stay thin.
- **i18n is a plain typed dictionary** (`src/i18n/`): `en.ts` is the source, `th.ts` must satisfy the same type. No hard-coded UI strings in components; use `useT()`. `uiLanguage` is detected from `navigator.language` once, at first launch (`settingsRepo.ensure`).
- **A study day starts at 04:00 local time** (`src/lib/time/studyDay.ts`). Anything "today" (daily limits, the same-day rules in the queue) is measured from `getStudyDayStart(now)`, never from midnight.
- **The session queue** (`buildQueue`, `src/lib/queue/`) is the single source for what is studied today. Home counts and the review screen both use it; `getDeckCounts` is for statistics only.

- **Statistics** are pure functions in `src/lib/stats/` (`buildStats` assembles the page). Days are whole study-day numbers. History (today, streak, per day, calendar, retention) includes ignored words; current state (cards by state, forecast, deck progress) counts only translated, non-ignored words in the enabled directions.
- **No charting library.** Charts are small SVG components in `src/components/charts/`, coloured by the `--chart-*` variables in `index.css`, each with a text or hidden-table equivalent.

## Data architecture

- **Vocabulary is static reference data. It is NEVER copied into IndexedDB.** The app fetches `src/data/vocab.json` at runtime (`loadVocab()` in `src/lib/vocab/`; imported with Vite's `?url`, never as a JSON module, so TypeScript doesn't type a 5,921-entry literal).
- **IndexedDB stores only user data:** cards (study progress), review logs, custom decks, settings, user edits to words, and ignored words. Beside them are the sync bookkeeping tables (`outbox`, `tombstones`, `syncState`).
- **Only the repositories in `src/db` write** (lint enforces it): each write stamps `updatedAt` and records what to upload or what was deleted, in the same transaction (`src/db/syncMeta.ts`). A new write path must do the same. A transaction callback must be an `async` function, or Dexie commits under its awaits.
- **Cards are created lazily**, the first time a word is studied. A word with no card row in a direction counts as "new".
- **Progress belongs to a word + direction, not to a deck.** The same word in two decks shares one card. Card id = `${wordId}:${direction}`.
- Built-in decks (`src/lib/decks/builtInDecks.ts`) are derived from the vocabulary by filter and never stored. `builtInDecksFor(vocab)` is the six Oxford decks plus those of any loaded pack; screens use it, never `BUILT_IN_DECKS` alone.
- **Data packs** (`docs/local-packs.md`, `src/lib/packs/`) are extra word lists built from `data/local/<id>/` into `src/data/local/<id>/pack.json` and `data/reports/local/<id>.md`. They are loaded only when built (`import.meta.glob`), merged by `mergePacks`, and never part of `vocab.json`, `translations.th.json` or the Oxford reports. **A pack is private by default:** `.gitignore` ignores the three `local/` folders, so nothing in them is committed, pushed or deployed. The IELTS C1 pack (`ielts`, credited to Interpass, not under the MIT licence, Thai AI-assisted and unverified) is published on purpose: it is un-ignored in `.gitignore`, listed in `PUBLIC_PACKS` in `scripts/noPrivateData.test.ts`, built and compared by CI like the Oxford data, and noticed in the README and Settings → About. Publishing any other pack needs all four changes and the owner's explicit decision. `scripts/noPrivateData.test.ts` also blocks secrets (`.env`, keys, Supabase secret keys) and every non-public pack. Tests use made-up packs (`makePack` in `src/lib/packs/testFixtures.ts`); the id `ielts` appears in tests only where the app itself names it. **A list may have no CEFR level** (`VocabEntry.level` is optional; its deck filter has no `levels`; no badge, no Level field, sorted after the levelled entries): One-Ielts (`ielts-reading`, the owner's own list, Thai and examples AI-written and unverified) is the second published pack, in the `numbered-csv-examples` format whose example sentences are in the source file and whose `exampleMark` is generated by `scripts/vocab/exampleMark.ts`. Its `note` column is `reviewNote`, shown only in the word panel. The build never changes a source field: `display`, `also` and `speech` are generated from template headwords (`scripts/vocab/forms.ts`, replaceable per entry in the pack's overrides), and example sentences come from the pack's `examples.json` (AI-written, unverified, checked by `npm run examples:check`).
- **The Idiom pack** (`idioms`, 800 entries, the `numbered-csv-idioms` format) is the third published pack (`PUBLIC_PACKS`, README and Settings → About notice: the owner's own word list of common idioms, definitions, translations and examples AI-written and unverified, removable on request). Its definitions and examples are our own wording, written with a source that must not be redistributed. That source lives only in `data/private/` (git-ignored, never staged): `scripts/noPrivateData.test.ts` fails if any tracked file is under it, or shares a run of six words with it (`findCopiedText`; the pack's own files are compared idiom by idiom instead, with the headword left out, because the idioms themselves are shared). `npm run idioms:check` makes the same comparison for `source.csv` (a run of six words or more, or an identical text, fails) and skips when the private file is absent, as on CI. Never copy, quote or paraphrase the source's wording or name into the repo, a test or a doc; tests use made-up text. Its `meaning_en` is the entry's `sense`; `data/local/idioms/batches/` (working files) stays ignored.
- **Progress rows for words that are not loaded** (a device without a pack that another device has) are kept and synced, shown nowhere as current state, and counted only as history. Anything that lists cards must skip a card whose word is not in `vocab.byId`.
- Dates in IndexedDB are epoch milliseconds (numbers) so they can be indexed. Map to and from ts-fsrs `Date`s only in `src/db/mappers.ts`.
- `EXPECTED_VOCAB_COUNT` (`src/lib/vocab/constants.ts`) must match `src/data/vocab.json`. `vocab.integrity.test.ts` fails if it doesn't; update it whenever `npm run build:vocab` changes the entry count.

### Adding a Dexie schema version

Never edit an existing `version(N)` in `src/db/db.ts` once real users may have data. To change the schema, add the next version:

1. Add a new `version(N+1)` block in `createDatabase()` after the last one. List only the tables whose indexes change (Dexie carries the others over). Keep the definition as an exported constant next to `SCHEMA_V1`.
2. If existing rows must change shape, add `.upgrade((tx) => tx.table('cards').toCollection().modify((card) => { ... }))`. Upgrades run once, inside a transaction, when a user opens the app on the new version.
3. Update the types in `src/types/` and the `VocabSrsDb` table types.
4. Add a test that creates a database at the old version (a plain `new Dexie(name)` with the old `SCHEMA_Vn` constants), writes rows, reopens it with the new schema, and checks the upgraded rows.

**Worked example: version 2 (Phase 4).** `reviewLogs` gained the compound index `[cardId+reviewedAt]` so one card's history can be read in time order:

```ts
export const SCHEMA_V2 = { reviewLogs: '++id, cardId, reviewedAt, [cardId+reviewedAt]' } as const
// in createDatabase():
database.version(1).stores(SCHEMA_V1)
database.version(2).stores(SCHEMA_V2) // only the changed table; the other four carry over
```

**Worked example: version 3 (Phase 5).** A new table, `ignoredWords`, for words the user doesn't want to study:

```ts
export const SCHEMA_V3 = { ignoredWords: 'wordId' } as const
// in createDatabase(), after version 2:
database.version(3).stores(SCHEMA_V3)
```

- A new table needs no `.upgrade()` either: it starts empty and no existing row is touched.
- The upgrade test builds a database from `SCHEMA_V1` + `SCHEMA_V2`, fills all five tables, snapshots them, reopens with `createDatabase()` and asserts every table is unchanged.
- Ignored words are left out by `buildQueue` (and `getTodaySummary`); their cards and review logs stay, so un-ignoring restores progress and statistics keep their history.

**Worked example: version 4 (Phase 9A, sync).** An index, three tables and a data backfill in one version:

```ts
export const SCHEMA_V4 = {
  reviewLogs: '++id, cardId, reviewedAt, [cardId+reviewedAt], syncId',
  outbox: '[kind+key]',
  tombstones: '[kind+key]',
  syncState: 'key',
} as const
// in createDatabase(), after version 3:
database.version(4).stores(SCHEMA_V4).upgrade(upgradeToV4)
```

- `upgradeToV4` fills `updatedAt` on every synced row and `syncId` on every review log. The values come from the row itself (`src/lib/sync/stamp.ts`), never from the clock, so two devices holding the same old row agree.
- Those functions are part of the upgrade: changing one changes what version 4 does.
- The `syncId` index is not unique, so that a duplicated log can never abort the upgrade.
- `src/db/migrationV4.test.ts` builds a filled v3 database and checks that only the two new fields were added.

- A new index needs no `.upgrade()`: Dexie builds it over the existing rows, and no row changes shape. Add `.upgrade()` only when data must be rewritten.
- `src/db/migration.test.ts` is the pattern for step 4: create a v1 database with its own name, fill every table, `close()`, then open `createDatabase(sameName)` and assert the rows survived, the old indexes still work, and the new index works on rows written before the upgrade.

### Optional fields on stored rows

Adding an optional field to a stored row needs no schema version when the field is not indexed (IndexedDB is schemaless about non-indexed properties) and old rows can simply lack it. Example: `ReviewLogEntry.durationMs` (Phase 4B) is the time from a card being shown to the rating, capped at 60 s by `capReviewDuration` so a card left open doesn't distort stats. Rows written before 4B have none, and consumers must treat it as possibly missing. Only bump the version when an index changes or existing rows must be rewritten.

## Data

- `data/raw/` is read-only source data. Scripts read from it and write to `src/data/` or `data/reports/`.
- Vocabulary IDs are frozen after Phase 2. Any later data fix must keep existing IDs or include a migration.
- Manual data corrections go in `data/overrides.json` (each with a `reason`), never in the raw CSVs. An override that matches no row fails the build.
- `src/data/vocab.json` and `data/reports/vocab-report.md` are generated by `npm run build:vocab` and committed. Never edit them by hand.
- **Never invent vocabulary or Thai translations in source code.**

## Thai translations

- **Claude Code writes the translations** directly into `data/translations/done/batch-NNN.json`, following `data/translations/GUIDELINES.md` exactly. No external APIs, no API keys. Scripts only prepare input, validate and merge.
- `npm run translations:prepare` writes the (derived, git-ignored) `data/translations/todo/batch-NNN.json`, 100 words each. It never overwrites a batch that already has output in `done/`.
- `npm run translations:build` validates every done batch and merges them into `src/data/translations.th.json` (a `TranslationMap`, committed like `vocab.json`) plus `data/reports/translations-report.md`. It fails on bad data; flags are advice.
- `verified` is always `false` in generated translations. Only a human sets it, via word edits.
- Missing translations are normal until every batch is done: `getTranslation(wordId)` returns `undefined`.

- Human corrections come back with `npm run translations:apply-edits -- <edits.json>` (the file Browse exports). Text rules live in `src/lib/translations/textRules.ts`, shared by the editor and both scripts.

## PWA and deployment

- The production base path is `/english_words_revision/` (`vite.config.ts`; `VITE_BASE` overrides). Dev and tests use `/`. Never write root-absolute asset URLs in code.
- The service worker precaches the app, `vocab.json`, the translations and the Thai fonts. It updates only when the user accepts (`UpdateBanner`); keep it that way, so a review is never interrupted.
- `npm run icons` regenerates the PNG/ICO files in `public/` from `public/icon.svg`.
- CI (`.github/workflows/ci.yml`) fails if the committed files in `src/data/` or `data/reports/` differ from what the scripts produce. Deploy runs only after CI passes on `main`.

## Backup

- A backup file (`src/lib/backup/format.ts`) holds every row of every table. After `parseBackup` has checked every row, restore works in one transaction: signed out it replaces everything (review log ids are kept); signed in it merges with the current data.
- The sync bookkeeping tables are the one exception: they describe this device, so they are never in a backup.
- **A new table or stored field must be added to `BackupData`, `validateBackup.ts`, `backupRepo` and the round-trip test.** A change to the file layout raises `BACKUP_VERSION`. A backup from a newer schema or file version is refused.

## UI

- **The theme is a class on `<html>`** (`@custom-variant dark` in `index.css`), so the setting can override the system. `ThemeSync` applies it; an inline script in `index.html` applies it before first paint from a localStorage copy. `theme.test.ts` runs that script, so change the two together.
- The UI supports English and Thai. Use the "Noto Sans Thai" font for Thai text.
- Mobile-first responsive design.

## Workflow

- Each phase ends with `npm run lint`, `npm run test` and `npm run build` all passing, then ONE conventional commit (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- At the end of each phase, print a short report: what was done, files created/changed, test count, and any problems or decisions the user should know about.

## Layout

| Path              | Purpose                                                    |
| ----------------- | ---------------------------------------------------------- |
| `src/types/`      | Domain types                                               |
| `src/db/`         | Dexie schema and repositories                              |
| `src/i18n/`       | UI dictionaries (en, th) and the `useT()` hook             |
| `src/lib/`        | Pure business logic (scheduling, import, stats) with tests |
| `src/features/`   | `review/`, `decks/`, `browse/`, `stats/`, `settings/`      |
| `src/components/` | Shared UI                                                  |
| `src/data/`       | Generated JSON the app loads                               |
| `scripts/`        | Node data-processing scripts (run with `tsx`)              |
| `data/raw/`       | Original CSVs (never edited)                               |
| `data/reports/`   | Generated data-quality reports                             |

## Commands

`npm run dev` · `build` · `preview` · `lint` · `format` · `test` · `test:watch` · `build:vocab` · `translations:prepare` · `translations:build` · `translations:apply-edits` · `translations:sample`
