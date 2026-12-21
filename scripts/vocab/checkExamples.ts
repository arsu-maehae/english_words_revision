/**
 * Quality checks for the example sentences of a data pack. The headword check
 * is deliberately loose: it catches a sentence about the wrong word or one that
 * drops a particle, not every grammatical slip. A person still has to read them.
 */
import { markSegments, wholeWords } from '../../src/lib/review/highlight.ts'
import {
  countWords,
  hasThaiCharacters,
  MAX_EXAMPLE_WORDS,
} from '../../src/lib/translations/textRules.ts'
import type { TranslationMap } from '../../src/types/translation.ts'
import type { VocabEntry } from '../../src/types/vocab.ts'
import { variantsOf } from './forms.ts'

export const MIN_EXAMPLE_WORDS = 4

/** Forms that no shared beginning would connect. */
const IRREGULAR: Record<string, string> = {
  a: 'an',
  an: 'a',
  be: 'am is are was were been being',
  bear: 'bore borne',
  beat: 'beaten',
  bring: 'brought',
  catch: 'caught',
  come: 'came',
  cut: 'cutting',
  do: 'does did done doing',
  draw: 'drew drawn',
  fall: 'fell fallen',
  feed: 'fed',
  feel: 'felt',
  find: 'found',
  flee: 'fled',
  get: 'got gotten getting',
  give: 'gave given',
  go: 'goes went gone going',
  grow: 'grew grown',
  hang: 'hung',
  have: 'has had having',
  hold: 'held',
  keep: 'kept',
  know: 'knew known',
  lay: 'laid',
  make: 'made',
  put: 'putting',
  say: 'said',
  see: 'saw seen',
  set: 'setting',
  stand: 'stood',
  strike: 'struck',
  take: 'took taken',
  tell: 'told',
  wear: 'wore worn',
}

/** Words of a template that stand for something else, so a sentence replaces them. */
const PLACEHOLDERS = new Set([
  ...['sth', 'sb', "sb's", 'your', "one's", 'yourself', 'i', 'he', 'she', 'you'],
])

/** The words a sentence must use, each as a list of acceptable alternatives. */
export function requiredWords(variant: string): string[][] {
  const open = /\betc\b/.test(variant)
  return (
    variant
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ') // optional words
      .replace(/,?\s*\betc\b\./g, ' ')
      // "do sth" / "doing sth" after "to" or "against" is the sentence's own verb.
      .replace(/\b(sth|sb)\/doing sth\b/g, ' ')
      .replace(/\b(to|against) do(?:ing)? sth\b/g, '$1')
      .replace(/\bdo sth\b/g, ' ')
      .split(/\s+/)
      // A choice in a template that ends in "etc." may be replaced by another.
      .filter((token) => !(open && token.includes('/')))
      .map((token) =>
        token
          .split('/')
          .map((choice) => choice.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, ''))
          .filter((choice) => choice !== ''),
      )
      .filter((choices) => choices.length > 0 && !choices.some((c) => PLACEHOLDERS.has(c)))
  )
}

/** True if `word` is `base` or plausibly a form of it. */
export function isFormOf(word: string, base: string): boolean {
  if (word === base || (IRREGULAR[base]?.split(' ').includes(word) ?? false)) return true
  if (base.length <= 3) {
    const doubled = base + base.slice(-1)
    return [
      `${base}s`,
      `${base}es`,
      `${base}ed`,
      `${base}d`,
      `${base}ing`,
      `${doubled}ed`,
      `${doubled}ing`,
    ].includes(word)
  }
  const stem = base.replace(/(?:is|e|y)$/, '')
  return word.startsWith(stem) && word.length <= base.length + 5
}

const wordsOf = (text: string): string[] =>
  text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []

/** True if the highlighted words cover one of the headword's variants. */
export function usesHeadword(mark: string, headword: string): boolean {
  const words = wordsOf(mark)
  return variantsOf(headword).some((variant) => {
    const required = requiredWords(variant)
    return required.every((choices) =>
      choices.some((choice) => words.some((word) => isFormOf(word, choice))),
    )
  })
}

/** The sense label (or one of its "/" choices) if the sentence just repeats it. */
export function copiedSense(sentence: string, sense: string, headword: string): string | undefined {
  const headwords = new Set(wordsOf(headword))
  return sense
    .toLowerCase()
    .split('/')
    .map((label) => label.trim())
    .find((label) => label !== '' && !headwords.has(label) && wholeWords(label).test(sentence))
}

const occurrences = (text: string, segment: string) => text.match(wholeWords(segment))?.length ?? 0

export interface ExampleProblem {
  id: string
  problem: string
}

/** Everything wrong with the examples of these entries. Empty when all is well. */
export function checkExamples(
  entries: readonly VocabEntry[],
  translations: TranslationMap,
): ExampleProblem[] {
  const problems: ExampleProblem[] = []
  const seen = { en: new Map<string, string>(), th: new Map<string, string>() }

  for (const entry of entries) {
    const report = (problem: string) => problems.push({ id: entry.id, problem })
    const { exampleEn = '', exampleTh = '', exampleMark = '' } = translations[entry.id] ?? {}
    if (exampleEn.trim() === '') report('no English example')
    if (exampleTh.trim() === '') report('no Thai example')
    if (exampleEn === '' || exampleTh === '') continue

    const count = countWords(exampleEn)
    if (count < MIN_EXAMPLE_WORDS || count > MAX_EXAMPLE_WORDS) {
      report(
        `${String(count)} words (allowed ${String(MIN_EXAMPLE_WORDS)}-${String(MAX_EXAMPLE_WORDS)})`,
      )
    }
    if (/[.!?]["”']?\s+["“']?\p{Lu}/u.test(exampleEn)) report('more than one sentence')
    if (!/[.!?]["”']?$/.test(exampleEn)) report('no final punctuation')
    if (!hasThaiCharacters(exampleTh)) report('the Thai example has no Thai characters')

    for (const [language, text] of [
      ['en', exampleEn],
      ['th', exampleTh],
    ] as const) {
      const key = text.trim().toLowerCase()
      const other = seen[language].get(key)
      if (other === undefined) seen[language].set(key, entry.id)
      else report(`same ${language === 'en' ? 'English' : 'Thai'} example as ${other}`)
    }

    const segments = markSegments(exampleMark)
    if (segments.length === 0) report('no highlighted span')
    for (const segment of segments) {
      const found = occurrences(exampleEn, segment)
      // Exactly once, so the highlight cannot land on another sense of the word.
      if (found !== 1) report(`"${segment}" occurs ${String(found)} times`)
    }
    if (segments.length > 0 && !usesHeadword(exampleMark, entry.word)) {
      report(`"${exampleMark}" does not use the headword "${entry.word}"`)
    }

    if (entry.sense !== undefined) {
      const label = copiedSense(exampleEn, entry.sense, entry.word)
      if (label !== undefined) report(`repeats the sense label "${label}"`)
    }
  }
  return problems
}
