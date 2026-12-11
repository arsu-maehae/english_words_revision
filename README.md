# Vocab SRS

A local-first, Anki-style flashcard app for learning English vocabulary from the Oxford 3000 and Oxford 5000 word lists, with Thai translations and FSRS spaced repetition.

> **Status:** Phase 1 of 8 — vocabulary data pipeline. The UI is not built yet.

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

## Project structure

See [CLAUDE.md](CLAUDE.md) for project rules and the folder layout.

## Data

Source word lists live in `data/raw/` and are never edited. `npm run build:vocab` turns them into `src/data/vocab.json` (5,921 entries) and writes `data/reports/vocab-report.md`. Both outputs are committed, so the app build does not depend on running the script.

The pipeline (`scripts/vocab/`) parses and validates the CSVs, normalizes parts of speech, cleans words, applies the manual corrections in `data/overrides.json`, flags questionable rows, resolves overlaps between the two lists (the 3000 entry wins) and assigns stable ids. It fails loudly on unexpected row counts, unknown parts of speech and stale overrides, and the output is deterministic. Read the [data-quality report](data/reports/vocab-report.md) for every flag, overlap and override.
