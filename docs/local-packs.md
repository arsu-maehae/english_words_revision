# Optional local data packs

A **pack** is a private word list that one person builds on their own machine and studies in the same app, as a deck of its own. It is **never committed, pushed or deployed**. Without a pack the app is exactly the Oxford 3000 and 5000 app.

Use one when you have a list you may not publish (a course's list, a book's, a teacher's) and want it beside the Oxford decks, with the same scheduling, statistics and backup.

## What stays out of the repository

| Path                         | What it is                                   | In git |
| ---------------------------- | -------------------------------------------- | ------ |
| `data/local/<id>/`           | Your source files and the pack's `pack.json` | no     |
| `src/data/local/<id>/`       | The built pack the app loads                 | no     |
| `data/reports/local/<id>.md` | The pack's build report                      | no     |

All three are in `.gitignore`, together with a few safety-net patterns for the file names such sources tend to have. CI never sees them, so CI builds, tests and deploys the Oxford app only. The generated Oxford files (`vocab.json`, the translations, the reports) never include a pack: the CI check that they are up to date stays valid with or without one.

`scripts/noPrivateData.test.ts` fails, locally and in CI, if a file that git tracks (or would add with `git add -A`) holds text that only private data holds, or has the name of such a source.

## Building a pack

1. Make `data/local/<id>/` (the folder name is the pack's id: lowercase letters, digits and `-`).
2. Put the source CSV in it, and a `pack.json` that says how to read it:

```json
{
  "format": "numbered-csv",
  "id": "mypack",
  "list": "mypack",
  "listLabel": "My pack",
  "idPrefix": "mypack-a",
  "source": "source.csv",
  "overrides": "overrides.json",
  "expectedRows": 500,
  "deck": { "id": "mypack-a", "name": "My pack · C1", "levels": ["C1"] }
}
```

3. Run `npm run build:vocab`. It builds every pack under `data/local/` into `src/data/local/<id>/pack.json` and writes `data/reports/local/<id>.md`. With no `data/local/` it says so and does nothing. A pack that cannot be built fails the command and says why.
4. Run `npm run dev` or `npm run build` as usual. The app finds the built packs by itself.

### The `numbered-csv` format

Columns `no,word,pos,sense,thai,level,source`, one header row.

- **Ids** are `<idPrefix>-<no>` with `no` padded to four digits, so they come from the file's own numbering and do not change when a word is corrected or the rows are reordered. Progress is stored against them.
- **`pos`** is a part of speech written out (`noun`, `verb`, `adjective`, …), or several separated by commas. An empty one on a multi-word entry becomes `phrase`. An empty one on a single word is an error, fixed with an override.
- **`sense`** is kept as its own field, apart from `note`, and shown after the word in lists and on the card.
- **`thai`** is used as given and is never marked verified. There are no example sentences.
- **`level`** is one of A1, A2, B1, B2 or C1.
- **Overrides** (`overrides.json`) correct a row without touching the source: `{ "match": { "no": 12, "word": "…" }, "set": { "pos": "…", "sense": "…" }, "reason": "…" }`. Each needs a reason; one that matches no row, or changes nothing, fails the build.

A pack's entries are separate from the Oxford ones even when a word is the same: they have their own cards and their own progress.

## How the app uses a pack

- The built pack is one JSON file, found with `import.meta.glob` at build time. With no pack built there is nothing to find, and nothing is downloaded or cached.
- It is loaded beside `vocab.json` and the translations. A pack that fails to download or is invalid is skipped, and the Oxford words load as usual. A pack whose ids clash with an Oxford word is left out whole.
- A pack adds its **deck** to Home, its **list** to the Browse filter, and its words to search. Statistics, backup and sync treat its words like any others.
- The production build precaches the pack when one was built into it, so it works offline.

## A device without the pack

Study progress syncs and restores as ids, and the server knows no vocabulary. A device that does not have a pack therefore may hold cards, review logs, edits, ignored words and custom-deck entries for words it cannot show. That is expected and safe:

- They are **kept**, and travel on through sync and backup unchanged.
- They are **left out** of what the device shows about its own words: the review queue, Home and the "reviews due" figure, Browse, and the current-state statistics (card states, forecast, deck progress).
- They **count as history**: reviews done and the streak in the statistics, and what was studied today against the daily limit of new cards.
- A restore from a backup says how many cards are for words this version does not have. It is a note, not an error.

`src/features/unknownWords.test.tsx`, `src/lib/packs/unknownWords.test.ts` and the "words this device has no data for" case in `src/lib/sync/engine.test.ts` check each of these.

## Sharing a pack with a second device of your own

Build it there too: copy `data/local/<id>/` over and run `npm run build:vocab`. A phone that opens the public site has no pack, because the deployed site is built by CI from the repository only. To use a pack on a phone, serve your own build to it (`npm run dev -- --host`, on your network).

## Licence

You are responsible for the right to use a source. Nothing in `data/local/` is covered by this repository's licence, and it never leaves your machine through this project.
