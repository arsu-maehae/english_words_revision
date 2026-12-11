import type { WordEdit } from '../types/translation.ts'
import * as wordEditRepo from './wordEditRepo.ts'
import { resetDatabase } from './test-utils.ts'

beforeEach(resetDatabase)

const edit = (wordId: string, extra: Partial<WordEdit> = {}): WordEdit => ({
  wordId,
  updatedAt: 1000,
  ...extra,
})

describe('wordEditRepo', () => {
  it('returns undefined for a word with no edit', async () => {
    expect(await wordEditRepo.get('nope')).toBeUndefined()
  })

  it('puts and gets an edit', async () => {
    const e = edit('w1', { thai: 'คำ', exampleEn: 'An example.', verified: true })
    await wordEditRepo.put(e)
    expect(await wordEditRepo.get('w1')).toEqual(e)
  })

  it('replaces the edit for the same word', async () => {
    await wordEditRepo.put(edit('w1', { thai: 'เก่า' }))
    await wordEditRepo.put(edit('w1', { thai: 'ใหม่', updatedAt: 2000 }))
    expect(await wordEditRepo.getAll()).toEqual([edit('w1', { thai: 'ใหม่', updatedAt: 2000 })])
  })

  it('lists all edits', async () => {
    await wordEditRepo.put(edit('a'))
    await wordEditRepo.put(edit('b'))
    expect((await wordEditRepo.getAll()).map((e) => e.wordId).sort()).toEqual(['a', 'b'])
  })
})
