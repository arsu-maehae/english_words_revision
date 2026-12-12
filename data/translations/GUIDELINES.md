# Translation guidelines

Thai translations are written by Claude Code directly into batch files. There are no external APIs and no API keys. Scripts only prepare the input, validate the output and merge it.

## Workflow

1. `npm run translations:prepare` writes `data/translations/todo/batch-NNN.json` (100 words each, list 3000 before 5000, then level A1 → C1, then word). It never overwrites a batch that already has output in `done/`. The `todo/` folder is derived from `src/data/vocab.json` and is not committed.
2. Translate a batch and save it as `data/translations/done/batch-NNN.json`.
3. `npm run translations:build` validates every done batch and merges them into `src/data/translations.th.json`, plus `data/reports/translations-report.md`.

Translate **every** word in the batch, even if unsure. Never skip an entry.

## Applying human corrections

Corrections made in the app (Browse → Export my edits) go back into the batches with `npm run translations:apply-edits -- path/to/edits.json`. It updates each edited word in the batch that holds it, lists the words no batch holds yet as skipped, and then runs `translations:build`. If anything in the file is invalid, nothing is changed.

## Batch output format

```json
{
  "batch": "001",
  "entries": {
    "<wordId>": {
      "thai": "…",
      "exampleEn": "…",
      "exampleTh": "…",
      "verified": false
    }
  },
  "uncertain": ["<wordId>"]
}
```

`<wordId>` is the `id` from the todo batch, unchanged.

## Rules for each field

### `thai`

- The meaning for **this part of speech** and **this sense**. Use the `note` to pick the sense: _bank_ n. "money" → ธนาคาร; _bank_ n. "river" → ฝั่งแม่น้ำ.
- 1–3 common meanings, most common first, separated by `, `.
- Natural, modern Thai as used in Thai dictionaries for learners.
- Use a Thai loanword only when it is the normal word (คอมพิวเตอร์).
- **Function words** (the, a/an, to, of, modal verbs, auxiliaries, and the like): where Thai has no direct equivalent, give a short usage explanation in Thai in parentheses, e.g. `(คำนำหน้านามชี้เฉพาะ)`.
- Must contain Thai characters.

### `exampleEn`

- One short, natural sentence, **at most 12 words** (the build fails above 15).
- Uses the word in **this** part of speech and sense.
- Vocabulary appropriate to the word's CEFR level (A1 words get A1-level sentences).
- Contains the word or an obvious inflection of it. The build flags examples that don't.

### `exampleTh`

- A natural Thai translation of `exampleEn`, not word-for-word.
- Must contain Thai characters.

### `verified`

- AI translation sessions must always write `verified: false`. Only human-reviewed edits applied through `translations:apply-edits` may set `true`.
- The build accepts either boolean: it cannot tell who wrote the value, so this rule is not checked.

## Sensitive words

Words such as abuse, rape, suicide, genocide, sex, sexy, racist, terrorism: translate accurately, with a neutral, factual, news-style example sentence. Nothing graphic, no jokes.

## Uncertain senses

If unsure of a sense, still translate, and add the id to the batch's `"uncertain"` list. A human reviews these first. Use it for real doubt about the sense or the best Thai rendering, not as a habit.

## What the build checks

| Result | Rule                                                                       |
| ------ | -------------------------------------------------------------------------- |
| fail   | unknown word id, or an id that appears in two batches                      |
| fail   | empty `thai`, or `thai` / `exampleTh` with no Thai characters (U+0E00–0E7F) |
| fail   | `verified` is not `true` or `false`                                        |
| fail   | `exampleEn` longer than 15 words                                           |
| flag   | `exampleEn` does not contain the word (first 4+ letters, case-insensitive) |
| flag   | id is in `uncertain`; missing example; incomplete batch                    |

## Revision 2

These rules refine the `thai` field. They apply to every batch from 001 on.

**a) Only real equivalent meanings.** The `thai` field lists meanings that genuinely translate the English word. Do not list particles (เลย, บ้าง, นะ, หรอก) as meanings unless they truly translate the word. Particles may appear in `exampleTh`.

**b) At most one usage note per entry.** A note goes in a single pair of parentheses at the END of the `thai` field, never in the middle and never more than once.

**c) Kinship words and other concepts where Thai is more specific than English.** List each Thai term with who it refers to, e.g. _aunt_ → `ป้า (พี่สาวของพ่อหรือแม่), น้า (น้องสาวของแม่), อา (น้องสาวของพ่อ)`. These per-term parentheses are the one allowed exception to (b).

**d) "..." marks word position only when necessary** (e.g. `...ที่แล้ว`, `อีก...หนึ่ง`). Always write it as three ASCII full stops, never the single character `…`.

## Revision 3

**a) Several common senses.** A word with several COMMON senses for that part of speech lists them in the `thai` field, up to 3, most common first. Example: _glass_ n. → `แก้ว, กระจก`; _capital_ n. → `เมืองหลวง, ตัวพิมพ์ใหญ่`. The example sentence shows the most common sense (the first one listed).

**b) "uncertain" means doubt, not ambiguity.** List an id in `uncertain` ONLY when you genuinely doubt that the translation is correct. Having several senses is not a reason by itself; list the senses (rule a) instead.

**c) Flags are advice, not targets.** Never reword a natural example just to silence an advisory flag. An example for _tooth_ that uses "teeth" is fine. Accept the flag and move on.

### Style checks (advisory flags)

`npm run translations:build` also reports these as advisory flags. They never fail the build.

| Flag | Meaning |
| ---- | ------- |
| `multiple-notes` | more than one parenthesised usage note in `thai` |
| `note-not-at-end` | a usage note that is not at the end of `thai` |
| `ellipsis-character` | the single character `…` instead of three full stops |
| `particle-as-meaning` | a bare particle (เลย, บ้าง, นะ, หรอก, …) listed as a meaning |
| `too-many-meanings` | more than 3 comma-separated meanings |
| `example-over-12-words` | `exampleEn` has more than 12 words (the build fails above 15) |

Entries where every comma-separated item has its own parenthesis (the kinship style in Revision 2 rule c, e.g. `ป้า (...), น้า (...), อา (...)`) are exempt from `multiple-notes`, `note-not-at-end` and `too-many-meanings`.

