# Data pack: ielts

| File | Rows read | Invalid rows | Entries output | With a sense | Phrases |
| --- | --- | --- | --- | --- | --- |
| source.csv | 1000 | 0 | 1000 | 343 | 245 |

Source: Interpass IELTS vocab 7.0. Ids are `ielts-c1-<no>`, from the file's `no` column; the Thai comes from the file and is never marked verified.

## Overrides (12)

| no | word | pos before | sense before | set | reason |
| --- | --- | --- | --- | --- | --- |
| 404 | cut across sth | GROUP |  | {"pos":"","sense":"GROUP"} | the sense was typed in the pos column (a phrasal verb with no part of speech); moved to sense |
| 405 | cut out sth or cut sth out | SHAPE |  | {"pos":"","sense":"SHAPE"} | the sense was typed in the pos column (a phrasal verb with no part of speech); moved to sense |
| 406 | cut out sth or cut sth out | STOP EATING |  | {"pos":"","sense":"STOP EATING"} | the sense was typed in the pos column (a phrasal verb with no part of speech); moved to sense |
| 703 | fit in with sth | SUCCESSFUL PART |  | {"pos":"","sense":"SUCCESSFUL PART"} | the sense was typed in the pos column (a phrasal verb with no part of speech); moved to sense |
| 5 | Absolutely! |  |  | {"pos":"exclamation"} | a single word with no part of speech; it is an exclamation (the Thai "แน่นอน! ใช่เลย!" is one too) |
| 108 | arts |  |  | {"pos":"noun"} | a single word with no part of speech; plural noun |
| 415 | days |  |  | {"pos":"noun"} | a single word with no part of speech; plural noun |
| 544 | dozens |  |  | {"pos":"noun"} | a single word with no part of speech; plural noun |
| 411 | How dare she/you, etc. |  |  | {"speech":"How dare you"} | "she/you" offers two people: the usual way to say it is to the person |
| 744 | from then/that day, etc. on |  |  | {"speech":"from that day on"} | the first choices, "then day", are not a phrase |
| 568 | how/what/why, etc. on earth? |  |  | {"speech":"what on earth?"} | "what on earth" is the common form, and the one in the example |
| 256 | catch up (sb) or catch (sb) up |  | BE AS GOOD AS | {"speech":"catch up"} | "catch up somebody" is not how it is said; the person is optional |

