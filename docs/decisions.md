# Decisions

Short records of the choices that shape this app: what we faced, what we chose, and what it costs.

## 1. Vocabulary is a static file, not database rows

**Context.** The app ships 5,921 entries that change only when we release. User data changes all the time.

**Decision.** We fetch `vocab.json` and the translations as static files and never copy them into IndexedDB. The database holds only what the user creates.

**Trade-off.** A release can fix words and translations with no data migration, and backups stay small. In exchange we search and filter in memory, and ids in the file must never change, because stored progress points at them.

## 2. Cards are created on first study, one per word and direction

**Context.** Two directions over the whole vocabulary would be nearly 12,000 cards, almost all untouched, and the same word can sit in a built-in deck and several custom ones.

**Decision.** We write a card only when a word is first answered, with an id made of the word id and the direction. Decks are only lists of words.

**Trade-off.** The database stays as small as what has been studied, learning a word once counts in every deck, and deleting a deck loses nothing. We have to derive every count of new words from the vocabulary minus the cards (that logic lives in `buildQueue`), and we cannot schedule one word differently in different decks.

## 3. FSRS for scheduling

**Context.** Spaced repetition needs a rule for when to show a card again.

**Decision.** We use FSRS through `ts-fsrs` and write no scheduling of our own. We chose it over SM-2 because it models the chance of recall and lets the user set a target.

**Trade-off.** We get a well-studied algorithm and a meaningful "desired retention" setting. Its behaviour is harder to predict by hand than SM-2's, and we use the default parameters rather than fitting them to each user.

## 4. A study day starts at 04:00

**Context.** Daily limits and streaks need a definition of "today", and people study past midnight.

**Decision.** The day runs from 04:00 to 04:00 local time, and everything "today" is measured from there.

**Trade-off.** A late session counts for the evening it belongs to. The rule is not configurable, and travelling across time zones can shift which day a review falls in.

## 5. Hash routing

**Context.** GitHub Pages serves files only: a deep link such as `/stats` would be a 404 without workarounds.

**Decision.** We keep routes after `#` with React Router's hash data router, which still supports blocking navigation when an edit is unsaved.

**Trade-off.** Every link and reload works on any static host. URLs look less clean, and the `#` cannot be used for plain in-page anchors.

## 6. Charts are our own SVG components

**Context.** The statistics page needs bars, a calendar heatmap and progress bars.

**Decision.** We draw them as small React components, each readable by keyboard and with a text or table equivalent.

**Trade-off.** No dependency, a small bundle and full control of accessibility and dark mode. A new kind of chart is work we have to do ourselves.

## 7. Source data is corrected through an overrides file

**Context.** The word-list CSVs contain duplicates, ambiguous senses and typos.

**Decision.** We never edit the raw files. Corrections go in `data/overrides.json`, each with a reason, and one that matches nothing fails the build.

**Trade-off.** Every change to the source is visible and survives replacing a CSV. It is more ceremony than fixing a cell, and an update to a CSV can require updating overrides.

## 8. Daily limits are global

**Context.** With many decks, limits per deck would add up to far more work than intended.

**Decision.** New-card and review limits apply to the whole day across all decks.

**Trade-off.** The setting means what it says. The numbers shown on each deck can't be added together, which Home has to explain.

## 9. Supabase for optional sync

**Context.** Progress should follow a signed-in user between devices, without a server of our own to write, host and keep secure.

**Decision.** Supabase (Postgres and Auth), reached only through supabase-js, with Row Level Security as the protection. One table of records, so that the schema rarely changes. The engine sees it through a two-method interface.

**Trade-off.** Nothing to run, and the provider can be swapped by writing another adapter. The free tier pauses idle projects, the library is large (about 57 kB compressed, loaded only on demand), and data is not encrypted end to end.

## 10. Local-first, and merge rather than replace

**Context.** The app works offline and without an account, and a device may already hold months of progress when its owner first signs in.

**Decision.** IndexedDB stays the source of truth and sync is background work. Devices merge record by record; there is no mode that replaces one side with the other. An outbox table records what to send.

**Trade-off.** Nothing is lost by signing in, and no screen waits for a network. In exchange the app has to handle conflicts, keep tombstones for deletions, and can end up with two decks of the same name.

## 11. Review logs are keyed by card and time

**Context.** A log's id is a local counter, and a backup restored on a second device carries the same review there.

**Decision.** `syncId = cardId@reviewedAt`, so a review has one key everywhere and logs can be united without duplicates.

**Trade-off.** Two answers to one card in the same millisecond would count as one, which a person cannot produce.

## 12. Last writer wins

**Context.** Two devices can change the same record while apart.

**Decision.** The version written later stays, with fixed tie-breaks. FSRS state is never combined or recalculated from the two histories.

**Trade-off.** Simple and the same on every device. A card reviewed on two offline devices follows only the later schedule, and the result depends on device clocks. Replaying both histories through FSRS would be more faithful; the logs are all kept, so it remains possible.

## 13. Sign in with an emailed code, not a link

**Context.** The app is installed on phones, where an installed app and the browser keep separate storage. A sign-in link opens in the browser.

**Decision.** The email carries a code that is typed into the app which asked for it. No redirect, and no social providers.

**Trade-off.** One flow that works installed or not. In exchange people switch to their mail and type digits, and the project needs its own SMTP server and two edited templates.

## 14. Extra word lists are packs, private unless published on purpose

**Context.** A person wanted a word list beside the Oxford decks. It was first built as private, local-only data, because the repository is public and its licence is not the project's. CI regenerates and compares `vocab.json` and the translations. Later the owner decided to publish the list on the live site and on their phone, and accepted the licence risk.

**Decision.** An extra list is a pack: built by `npm run build:vocab` from a source folder into its own file, which the app loads when it is there. It is never part of the generated Oxford data. A pack is ignored by git by default; the IELTS C1 pack is published on purpose, by an explicit exception in `.gitignore` and `PUBLIC_PACKS` in `scripts/noPrivateData.test.ts`, with its credit and licence notice in the README and in Settings → About. The same test still blocks secrets and every other pack.

**Trade-off.** CI builds, checks and deploys the pack, so every device has it and the code is exercised against the real file. In exchange, the repository now carries data that is not under the MIT licence (named as such in the README, and removed on request), and a pack can only become public through a visible, reviewed change.
