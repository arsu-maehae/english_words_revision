# Data packs

A **pack** is an extra word list that is studied in the same app as a deck of its own, with the same scheduling, statistics, backup and sync. It is built from a source file by `npm run build:vocab`, kept apart from the Oxford data, and loaded by the app when it has been built.

A pack is **private by default**: it stays on the machine that built it and is never committed, pushed or deployed. A pack becomes **public** only on purpose, by being listed in `PUBLIC_PACKS` in `scripts/noPrivateData.test.ts` and un-ignored in `.gitignore`. Three are public today:

| Pack            | What                                                                            | Credit                                                 | Licence                            |
| --------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------- |
| `ielts`         | The IELTS C1 word list, 1,000 entries                                           | Interpass ([interpass.in.th](https://interpass.in.th)) | **Not covered by the MIT licence** |
| `ielts-reading` | "One-Ielts": the owner's own word list from IELTS reading practice, 302 entries | The repository owner, no third party                   | Not from a third party             |
| `idioms`        | "Idiom": the owner's own word list of common idioms, 800 entries                | The repository owner, no third party                   | Not from a third party             |

The IELTS C1 Thai meanings are AI-assisted and not human-verified, and it is removed on request. The One-Ielts Thai meanings and example sentences are AI-written and not human-verified. The Idiom definitions, translations and examples are AI-written and not verified by a human, and the deck is deleted on request. The notice is in the README and under Settings → About; the owner of the repository included it at their own risk. Make the same decision, and write the same notices, before you publish any other pack.

## Where a pack lives

| Path                         | What it is                                  | Private pack | Public pack (`ielts`, `ielts-reading`, `idioms`) |
| ---------------------------- | ------------------------------------------- | ------------ | ------------------------------------------------ |
| `data/local/<id>/`           | The source files and the pack's `pack.json` | ignored      | tracked                                          |
| `src/data/local/<id>/`       | The built pack the app loads                | ignored      | tracked                                          |
| `data/reports/local/<id>.md` | The pack's build report                     | ignored      | tracked                                          |

`.gitignore` ignores everything under the three `local/` folders and then un-ignores the public pack's paths, so a new pack is private until someone changes both that file and `PUBLIC_PACKS`.

A public pack is built from tracked sources, so CI rebuilds it and the check `git diff --exit-code -- src/data data/reports` compares the result with what is committed, exactly as for the Oxford data. After changing a pack's source or overrides, run `npm run build:vocab` and commit the rebuilt files. The deployed site is built by CI and includes the pack. The generated Oxford files (`vocab.json`, the translations and their reports) never include a pack.

`scripts/noPrivateData.test.ts` runs locally and in CI over every file that git tracks (or would add with `git add -A`). It fails if:

- a file is, or holds, a secret: `.env` files other than `.env.example`, key files, the local Claude settings, a Supabase service key, a private key block;
- a pack that is not in `PUBLIC_PACKS` has any file under the three `local/` folders;
- the README lacks the licence notice of a public pack.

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
  "examples": "examples.json",
  "expectedRows": 500,
  "deck": { "id": "mypack-a", "name": "My pack · C1", "levels": ["C1"] }
}
```

3. Run `npm run build:vocab`. It builds every pack under `data/local/` into `src/data/local/<id>/pack.json` and writes `data/reports/local/<id>.md`. With no `data/local/` it says so and does nothing. A pack that cannot be built fails the command and says why.
4. Run `npm run dev` or `npm run build` as usual. The app finds the built packs by itself. Until the pack is public it is ignored by git, so it is on your machine only.

### The `numbered-csv` format (default layout)

Columns `no,word,pos,sense,thai,level,source`, one header row.

- **Ids** are `<idPrefix>-<no>` with `no` padded to four digits, so they come from the file's own numbering and do not change when a word is corrected or the rows are reordered. Progress is stored against them.
- **`pos`** is a part of speech written out (`noun`, `verb`, `adjective`, …), or several separated by commas. An empty one on a multi-word entry becomes `phrase`. An empty one on a single word is an error, fixed with an override.
- **`sense`** is kept as its own field, apart from `note`, and shown after the word in lists and on the card.
- **`thai`** is used as given and is never marked verified. There are no example sentences.
- **`level`** is one of A1, A2, B1, B2 or C1.
- **Overrides** (`overrides.json`) correct a row without touching the source: `{ "match": { "no": 12, "word": "…" }, "set": { "pos": "…", "sense": "…" }, "reason": "…" }`. Each needs a reason; one that matches no row, or changes nothing, fails the build.

### The `numbered-csv-examples` format

Columns `no,word,pos,meaning_th,example_en,example_th,note,source`, one header row. For a list that brings its own example for every word, and has no CEFR level. Ids, `pos` and overrides work as above, with these differences:

- **`meaning_th`** is the Thai meaning, used as given and never marked verified.
- **`example_en`, `example_th`** are the example, in both languages. They are copied as they are. Each word must have both, and `example_th` must contain Thai characters.
- **`exampleMark`**, the words to highlight, is not in the file. The build finds it with the card's own word rule (`scripts/vocab/exampleMark.ts`): the headword as it stands in the sentence, one span for `alpine lakes`, several joined by `...` when other words come between. A sentence that does not use the headword fails the build; an override can give the mark instead: `"set": { "exampleMark": "…" }`.
- **`note`** is the owner's own hint (for example "AMBIGUOUS: …"). It is kept as `reviewNote` and shown in the word panel only, never on a card. A cell that is a spreadsheet error (`#NAME?`) is left out and listed in the report; the file is not changed.
- **No level and no sense.** The deck has no `levels` in `pack.json` (`"deck": { "id": "…", "name": "…" }`), so it holds every entry of the list, and no level badge is shown anywhere.
- **Each word once.** A word that appears twice (ignoring case) is an invalid row.

```json
{
  "format": "numbered-csv-examples",
  "id": "ielts-reading",
  "list": "ielts-reading",
  "listLabel": "One-Ielts",
  "idPrefix": "ielts-reading",
  "source": "source.csv",
  "overrides": "overrides.json",
  "expectedRows": 302,
  "deck": { "id": "ielts-reading", "name": "One-Ielts" }
}
```

### The `numbered-csv-idioms` format

Columns `no,idiom,pos,meaning_en,meaning_th,example_en,example_th,note`, one header row, no source column. For a list of expressions that brings its own English definition and examples, and has no CEFR level. It works like the examples format, with these differences:

- **`idiom`** is the headword, written with the usual slots (`sb`, `sth`, `one's`, `oneself`), `;` between variants, and a label in brackets when two entries share a headword (`hot (stolen)`; give such an entry a `speech` override so the label is not read aloud).
- **`pos`** is `phrase` for an expression of several words (`phrase` on a single word is an invalid row) and a real part of speech for a single word.
- **`meaning_en`** is a short English definition. It is kept as the entry's `sense`, so the card shows it in italics under the headword and the word panel lists it as "Sense". It is required.
- **Generated marks** also cover irregular forms (`was`, `bit`, `stank`), a doubled last letter (`nipped`), and a slot filled by a short phrase (`ants in their pants`).

### Checking a pack against a private source

A list that was written from a source you may not republish can be compared with it without the source ever being tracked: keep the source in `data/private/` (git-ignored and never staged; `scripts/noPrivateData.test.ts` fails if a tracked file sits in that folder or shares a run of six words with the private text, apart from the Idiom pack's own files, which are compared idiom by idiom with the headword left out). `npm run idioms:check` compares the `meaning_en` and `example_en` columns of `data/local/idioms/source.csv` with `data/private/book-idioms.csv` and fails when a definition or example is identical to the source, or shares a run of six or more words with any of its cells (the headword is left out of the comparison). It lists shorter shared runs and close definitions as advice, and skips with a message when either file is missing, as on CI.

### Generated forms

A source often writes headwords as dictionary templates. The source word is never changed; the build adds the fields below when they differ from it (`scripts/vocab/forms.ts`).

| Field     | What it is                              | Rule                                                                                                                                 |
| --------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `display` | Shown on the card, in Browse, the panel | The first of the variants split by `;`, or by `or` when both sides start with the same word. `sth`, `sb`, brackets and slashes stay. |
| `also`    | The "also:" line                        | The other variants.                                                                                                                  |
| `speech`  | What the speaker button reads           | `sth` "something", `sb` "somebody", brackets read, the first of the choices around `/`, no "etc.".                                   |

An override can replace any of them: `"set": { "speech": "How dare you" }`, with a reason like any other. One that the rules already satisfy fails the build.

### Example sentences

`examples.json` (named by `"examples"` in `pack.json`) holds one sentence per entry id, apart from the source so that it can be rewritten:

```json
{
  "mypack-a-0001": {
    "exampleEn": "Please put the meeting off until Friday.",
    "exampleTh": "…",
    "exampleMark": "put ... off"
  }
}
```

The fields are those of the Oxford translations, so the card, the word panel and word edits treat them alike. `exampleMark` names the words to highlight, as they stand in the sentence, with `...` between parts that are apart. Without it, or if the user has rewritten the sentence, the headword is matched instead. The build fails if an id is unknown or a mark is not in its sentence.

`npm run examples:check` lists sentences that are missing, too short or too long (4 to 15 words), repeated, without Thai, not about the headword, or that repeat the sense label. The headword check is loose; it does not replace reading them. The IELTS C1 and One-Ielts sentences were written by AI and are not human-verified.

A pack's entries are separate from the Oxford ones even when a word is the same: they have their own cards and their own progress.

## How the app uses a pack

- The built pack is one JSON file, found with `import.meta.glob` at build time. With no pack built there is nothing to find, and nothing is downloaded or cached. The deployed site has the public packs, because CI builds them from the repository.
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

## Using a pack on a second device

- **A public pack** comes with the deployed site: open the site on the phone and it is there after the next update (the app asks before it updates).
- **A private pack** is built on each machine that needs it: copy `data/local/<id>/` over and run `npm run build:vocab`. A phone that opens the public site has no private pack. To use one there, serve your own build to it (`npm run dev -- --host`, on your network).

## Licence

You are responsible for the right to use a source. Nothing in `data/local/` is covered by this repository's licence. A private pack never leaves your machine through this project; a public one is published with the repository and the site, with the notice above.
