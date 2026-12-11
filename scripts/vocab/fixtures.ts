import type { WorkingEntry } from './types.ts'

/** Build a WorkingEntry for tests, with sensible defaults. */
export function entry(overrides: Partial<WorkingEntry> = {}): WorkingEntry {
  const word = overrides.word ?? 'word'
  const posRaw = overrides.posRaw ?? 'n.'
  return {
    list: '3000',
    row: 1,
    rawWord: word,
    rawPos: posRaw,
    word,
    posRaw,
    pos: ['noun'],
    level: 'A1',
    note: undefined,
    flags: [],
    ...overrides,
  }
}

export const HEADER = 'word,pos,level,list,note'
