/**
 * Helpers for comparing our own text with a copyrighted source that must never
 * be published (kept in `data/private/`, git-ignored). Nothing here contains
 * any of that text: the functions only compare what they are given.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import Papa from 'papaparse'
import { isFormOf } from './checkExamples.ts'

/** The words of a text: lower case, curly apostrophes made straight, no punctuation. */
export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .replaceAll('’', "'")
    .match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? []

/** Words of a headword template that stand for another word or two in a sentence. */
const SLOT_ONE = new Set(["one's", "sb's", "someone's", "somebody's"])
const SLOT_MANY = new Set(['sb', 'sth', 'someone', 'something', 'somebody', 'oneself'])

/**
 * Where the headword (an idiom, with "one's" / "sb" / "sth" slots and forms of
 * its words) is in `tokens`: [start, end) pairs, left to right, not overlapping.
 */
export function findHeadword(tokens: readonly string[], headword: string): [number, number][] {
  const pattern = wordsOf(headword.replace(/\([^)]*\)/g, ' '))
  if (pattern.length === 0) return []
  const matchFrom = (p: number, t: number): number | undefined => {
    if (p === pattern.length) return t
    const word = pattern[p] ?? ''
    if (SLOT_ONE.has(word)) return t < tokens.length ? matchFrom(p + 1, t + 1) : undefined
    if (SLOT_MANY.has(word)) {
      for (const take of [1, 2, 3]) {
        const end = t + take <= tokens.length ? matchFrom(p + 1, t + take) : undefined
        if (end !== undefined) return end
      }
      return undefined
    }
    const here = tokens[t]
    return here !== undefined && isFormOf(here, word) ? matchFrom(p + 1, t + 1) : undefined
  }
  const found: [number, number][] = []
  for (let start = 0; start < tokens.length;) {
    const end = matchFrom(0, start)
    if (end === undefined) start += 1
    else {
      found.push([start, end])
      start = end
    }
  }
  return found
}

/** `tokens` with the headword replaced by a break that no other text can share. */
export function maskHeadword(tokens: readonly string[], headword: string): string[] {
  const masked = [...tokens]
  for (const [start, end] of findHeadword(tokens, headword)) {
    for (let i = start; i < end; i += 1) masked[i] = '\0'
  }
  return masked
}

/** The longest run of words that both lists have, in the same order, and where it is in `a`. */
export function longestSharedRun(
  a: readonly string[],
  b: readonly string[],
): { length: number; words: string[] } {
  let best = { length: 0, end: 0 }
  let previous = new Array<number>(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i += 1) {
    const row = new Array<number>(b.length + 1).fill(0)
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] === b[j - 1] && a[i - 1] !== '\0') {
        row[j] = (previous[j - 1] ?? 0) + 1
        if ((row[j] ?? 0) > best.length) best = { length: row[j] ?? 0, end: i }
      }
    }
    previous = row
  }
  return { length: best.length, words: a.slice(best.end - best.length, best.end) }
}

/** Every cell of every CSV in `dir` (and every line of any other file in it). */
export function readPrivateCells(dir: string): string[] {
  if (!existsSync(dir)) return []
  const cells: string[] = []
  for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const file = path.join(dir, name)
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch {
      continue // a folder
    }
    if (/\.csv$/i.test(name)) {
      for (const row of Papa.parse<string[]>(text, { header: false }).data) cells.push(...row)
    } else cells.push(...text.split(/\r?\n/))
  }
  return cells.map((cell) => cell.trim()).filter((cell) => cell !== '')
}

/** A shared run of this many words counts as copying (a headword is shorter). */
export const MIN_COPIED_WORDS = 6

export interface TextFile {
  path: string
  content: Buffer
}

export interface CopiedTextOptions {
  /** Paths that are compared some other way (a pack's files, whose headwords are shared). */
  exempt?: RegExp
  /** Ordinary runs of words (made-up examples of everyday speech) that are not copying. */
  allowed?: readonly string[]
}

/**
 * Files that share a run of MIN_COPIED_WORDS words or more, in the same order,
 * with a cell of the private text, whatever the case or punctuation. A run of
 * that length contains a window of exactly that length, so scanning windows
 * finds every longer run too. A file in the private folder is not looked at.
 */
export function findCopiedText(
  files: readonly TextFile[],
  cells: readonly string[],
  options: CopiedTextOptions = {},
): string[] {
  const allowed = new Set((options.allowed ?? []).map((run) => wordsOf(run).join(' ')))
  const windows = new Set<string>()
  for (const cell of cells) {
    const words = wordsOf(cell)
    for (let i = 0; i + MIN_COPIED_WORDS <= words.length; i += 1) {
      const key = words.slice(i, i + MIN_COPIED_WORDS).join(' ')
      if (!allowed.has(key)) windows.add(key)
    }
  }
  if (windows.size === 0) return []
  const problems: string[] = []
  for (const file of files) {
    if (/(^|\/)data\/private\//.test(file.path)) continue
    if (options.exempt?.test(file.path) === true) continue
    const words = wordsOf(file.content.toString('utf8'))
    for (let i = 0; i + MIN_COPIED_WORDS <= words.length; i += 1) {
      if (windows.has(words.slice(i, i + MIN_COPIED_WORDS).join(' '))) {
        problems.push(
          `${file.path}: shares a run of ${String(MIN_COPIED_WORDS)} or more words with the private text`,
        )
        break
      }
    }
  }
  return problems
}
