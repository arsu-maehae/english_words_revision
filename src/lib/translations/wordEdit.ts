import type { TranslationEntry, WordEdit } from '../../types/translation.ts'
import { countWords, hasThaiCharacters, MAX_EXAMPLE_WORDS } from './textRules.ts'

/** What the edit form holds. Text fields are '' when there is nothing. */
export interface EditForm {
  thai: string
  exampleEn: string
  exampleTh: string
  verified: boolean
}

export type EditError = 'thaiRequired' | 'noThaiCharacters' | 'tooManyWords' | 'verifiedNeedsThai'

export type EditErrors = Partial<Record<keyof EditForm, EditError>>

/** The form's starting values: the shipped translation with any edit on top. */
export function formFromSources(
  shipped: TranslationEntry | undefined,
  edit: WordEdit | undefined,
): EditForm {
  return {
    thai: edit?.thai !== undefined && edit.thai !== '' ? edit.thai : (shipped?.thai ?? ''),
    exampleEn: edit?.exampleEn ?? shipped?.exampleEn ?? '',
    exampleTh: edit?.exampleTh ?? shipped?.exampleTh ?? '',
    verified: edit?.verified ?? shipped?.verified ?? false,
  }
}

const trimmed = (form: EditForm): EditForm => ({
  thai: form.thai.trim(),
  exampleEn: form.exampleEn.trim(),
  exampleTh: form.exampleTh.trim(),
  verified: form.verified,
})

/**
 * What is wrong with the form, per field. An empty object means it can be
 * saved. A word with no shipped translation may be left without Thai (it then
 * stays "awaiting"); a translated word may not have its Thai blanked.
 */
export function validateEditForm(
  input: EditForm,
  shipped: TranslationEntry | undefined,
): EditErrors {
  const form = trimmed(input)
  const errors: EditErrors = {}
  if (form.thai === '') {
    if (shipped !== undefined) errors.thai = 'thaiRequired'
    else if (form.verified) errors.verified = 'verifiedNeedsThai'
  } else if (!hasThaiCharacters(form.thai)) {
    errors.thai = 'noThaiCharacters'
  }
  if (countWords(form.exampleEn) > MAX_EXAMPLE_WORDS) errors.exampleEn = 'tooManyWords'
  if (form.exampleTh !== '' && !hasThaiCharacters(form.exampleTh)) {
    errors.exampleTh = 'noThaiCharacters'
  }
  return errors
}

/**
 * The edit to store for a valid form: only what differs from the shipped
 * translation. An example that was cleared is stored as '' (remove it).
 * Returns undefined when nothing differs, i.e. there is nothing to keep.
 */
export function buildWordEdit(
  wordId: string,
  input: EditForm,
  shipped: TranslationEntry | undefined,
  now: number,
): WordEdit | undefined {
  const form = trimmed(input)
  const edit: Omit<WordEdit, 'wordId' | 'updatedAt'> = {}
  if (form.thai !== '' && form.thai !== shipped?.thai) edit.thai = form.thai
  if (form.exampleEn !== (shipped?.exampleEn ?? '')) edit.exampleEn = form.exampleEn
  if (form.exampleTh !== (shipped?.exampleTh ?? '')) edit.exampleTh = form.exampleTh
  if (form.verified !== (shipped?.verified ?? false)) edit.verified = form.verified
  return Object.keys(edit).length === 0 ? undefined : { wordId, ...edit, updatedAt: now }
}

/** The edits.json file that `translations:apply-edits` reads. */
export interface EditsFile {
  exportedAt: string
  edits: Record<string, Omit<WordEdit, 'wordId' | 'updatedAt'>>
}

/** The user's edits, ready to download. Words not in the vocabulary are left out. */
export function buildEditsExport(
  edits: readonly WordEdit[],
  vocab: { byId: ReadonlyMap<string, unknown> },
  now: Date,
): EditsFile {
  const sorted = [...edits].sort((a, b) => (a.wordId < b.wordId ? -1 : 1))
  const out: EditsFile['edits'] = {}
  for (const { wordId, updatedAt: _updatedAt, ...fields } of sorted) {
    if (vocab.byId.has(wordId) && Object.keys(fields).length > 0) out[wordId] = fields
  }
  return { exportedAt: now.toISOString(), edits: out }
}
