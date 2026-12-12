/**
 * Rules for translation text, shared by the word editor, `translations:build`
 * and `translations:apply-edits`, so that what the app accepts the build
 * accepts too.
 */

/** Longest English example, in words. */
export const MAX_EXAMPLE_WORDS = 15

/** Any Thai-block character (U+0E00 - U+0E7F). */
export const hasThaiCharacters = (text: string): boolean => /[฀-๿]/.test(text)

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length
