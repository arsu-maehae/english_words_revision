# Vocab SRS

[![CI](https://github.com/arsu-maehae/english_words_revision/actions/workflows/ci.yml/badge.svg)](https://github.com/arsu-maehae/english_words_revision/actions/workflows/ci.yml)

A local-first, Anki-style flashcard app for learning English vocabulary from the Oxford 3000 and Oxford 5000 word lists, with Thai translations and FSRS spaced repetition.

> **Status:** Phase 3 — Thai translations (pilot batch done). Studying is not built yet.

## Tech stack

- [Vite](https://vite.dev) + [React](https://react.dev) + TypeScript (strict)
- [Tailwind CSS](https://tailwindcss.com)
- [Dexie](https://dexie.org) (IndexedDB) for local storage
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) for scheduling
- [React Router](https://reactrouter.com), [PapaParse](https://www.papaparse.com)
- ESLint + Prettier, [Vitest](https://vitest.dev) + React Testing Library

## Getting started

```bash
npm install
npm run dev
```

| Script               | Description                         |
| -------------------- | ----------------------------------- |
| `npm run dev`        | Start the dev server                |
| `npm run build`      | Type-check and build for production |
| `npm run preview`    | Preview the production build        |
| `npm run lint`       | Lint with ESLint                    |
| `npm run format`     | Format with Prettier                |
| `npm run test`       | Run the test suite once             |
| `npm run test:watch` | Run tests in watch mode             |

## How it works

- **Local-first.** Everything you do is stored in your browser's IndexedDB (via Dexie). There is no backend and there are no accounts.
- **Vocabulary is static.** `src/data/vocab.json` is fetched at runtime and never copied into the database. IndexedDB holds only your data: cards, review logs, custom decks, settings and word edits.
- **Cards are created lazily.** A word with no card yet counts as new. Progress belongs to a word and direction (English→Thai or Thai→English), so a word in two decks shares one card.

## Project structure

See [CLAUDE.md](CLAUDE.md) for project rules and the folder layout.

## Data

Source word lists live in `data/raw/` and are never edited. `npm run build:vocab` turns them into `src/data/vocab.json` (5,921 entries) and writes `data/reports/vocab-report.md`. Both outputs are committed, so the app build does not depend on running the script.

The pipeline (`scripts/vocab/`) parses and validates the CSVs, normalizes parts of speech, cleans words, applies the manual corrections in `data/overrides.json`, flags questionable rows, resolves overlaps between the two lists (the 3000 entry wins) and assigns stable ids. It fails loudly on unexpected row counts, unknown parts of speech and stale overrides, and the output is deterministic. Read the [data-quality report](data/reports/vocab-report.md) for every flag, overlap and override.

## Thai translations

Translations are written in batches of 100 words (`data/translations/done/`) following [the guidelines](data/translations/GUIDELINES.md), then merged and validated by `npm run translations:build` into `src/data/translations.th.json`. See the [translations report](data/reports/translations-report.md) for coverage and flags. Every translation ships with `verified: false` until a person has checked it.
