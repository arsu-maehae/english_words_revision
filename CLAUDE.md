# Project rules

Vocab SRS: an Anki-style flashcard web app for learning English vocabulary (Oxford 3000 + Oxford 5000) with Thai translations.

## Architecture

- **Local-first.** All user data lives in IndexedDB via Dexie. No backend, no accounts.
- **Spaced repetition uses `ts-fsrs`.** Never write a custom scheduling algorithm.
- **Strict TypeScript, no `any`.** Domain types live in `src/types`.
- **Business logic lives in `src/lib` as pure functions with unit tests.** Components stay thin.

## Data

- `data/raw/` is read-only source data. Scripts read from it and write to `src/data/` or `data/reports/`.
- **Never invent vocabulary or Thai translations in source code.**

## UI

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
| `src/lib/`        | Pure business logic (scheduling, import, stats) with tests |
| `src/features/`   | `review/`, `decks/`, `browse/`, `stats/`, `settings/`      |
| `src/components/` | Shared UI                                                  |
| `src/data/`       | Generated JSON the app loads                               |
| `scripts/`        | Node data-processing scripts (run with `tsx`)              |
| `data/raw/`       | Original CSVs (never edited)                               |
| `data/reports/`   | Generated data-quality reports                             |

## Commands

`npm run dev` · `build` · `preview` · `lint` · `format` · `test` · `test:watch`
