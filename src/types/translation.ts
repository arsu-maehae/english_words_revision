/** One entry of the (Phase 3) translations file: Record<wordId, TranslationEntry>. */
export interface TranslationEntry {
  thai: string
  exampleEn?: string
  exampleTh?: string
  /**
   * The words of `exampleEn` to highlight, as they appear there; parts that are
   * apart in the sentence are joined with " ... ". Without it the headword is
   * matched instead.
   */
  exampleMark?: string
  /** True once a human has checked the translation. */
  verified: boolean
}

export type TranslationMap = Record<string, TranslationEntry>

/** A user edit on top of the shipped translation. Stored in IndexedDB. */
export interface WordEdit {
  wordId: string
  thai?: string
  exampleEn?: string
  exampleTh?: string
  verified?: boolean
  /** Epoch ms. */
  updatedAt: number
}
