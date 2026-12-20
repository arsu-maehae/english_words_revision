import { makePack } from '../packs/testFixtures.ts'
import { makeEntries, makeVocab } from './testFixtures.ts'
import { mergePacks } from './mergePacks.ts'

describe('mergePacks', () => {
  const base = makeVocab(makeEntries('3000', 'A1', 2))

  it('is the very same vocabulary when there are no packs', () => {
    expect(mergePacks(base, [])).toBe(base)
  })

  it('adds the entries after the Oxford ones, and tells which packs are in', () => {
    const merged = mergePacks(base, [makePack('aaa', 2), makePack('bbb', 1)])
    expect(merged.entries.map((entry) => entry.id)).toEqual([
      '3000-A1-0',
      '3000-A1-1',
      'aaa-0001',
      'aaa-0002',
      'bbb-0001',
    ])
    expect(merged.byId.get('bbb-0001')?.list).toBe('bbb')
    expect(merged.packs.map((pack) => pack.id)).toEqual(['aaa', 'bbb'])
    expect(base.entries).toHaveLength(2)
  })

  it('leaves out a pack whose ids clash with a word already there, whole', () => {
    const clash = makePack('3000-A1', 1, { list: 'clashing' })
    const merged = mergePacks(base, [
      clash.vocab[0] ? { ...clash, vocab: [{ ...clash.vocab[0], id: '3000-A1-0' }] } : clash,
      makePack('ok', 1),
    ])
    expect(merged.packs.map((pack) => pack.id)).toEqual(['ok'])
    expect(merged.byId.get('3000-A1-0')?.list).toBe('3000')
    expect(merged.entries).toHaveLength(3)
  })
})
