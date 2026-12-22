import type { LoadedVocab } from '../vocab/validateVocab.ts'
import { makeEntry } from '../vocab/testFixtures.ts'
import { PACK_FORMAT, type LocalPack } from './types.ts'

/** A valid pack with `count` made-up entries, ids `${id}-0001`, ... */
export function makePack(id = 'extra', count = 3, overrides: Partial<LocalPack> = {}): LocalPack {
  const list = overrides.list ?? id
  const vocab = Array.from({ length: count }, (_, i) =>
    makeEntry({
      id: `${id}-${String(i + 1).padStart(4, '0')}`,
      word: `${id}word${String(i + 1)}`,
      level: 'C1',
      list,
    }),
  )
  return {
    format: PACK_FORMAT,
    id,
    list,
    listLabel: `Pack ${id}`,
    decks: [{ id: `${id}-c1`, name: `Pack ${id} · C1`, filter: { list, levels: ['C1'] } }],
    vocab,
    translations: Object.fromEntries(
      vocab.map((entry) => [entry.id, { thai: 'คำ', verified: false }]),
    ),
    ...overrides,
  }
}

/**
 * A pack of a list with no CEFR level: no entry has one and its deck names none.
 * The first entry carries a review note, the others none.
 */
export function makeLevellessPack(id = 'own', count = 3): LocalPack {
  const base = makePack(id, count)
  return {
    ...base,
    listLabel: `List ${id}`,
    decks: [{ id, name: `Deck ${id}`, filter: { list: base.list } }],
    vocab: base.vocab.map((entry, index) => {
      const { level: _level, ...rest } = entry
      return index === 0 ? { ...rest, reviewNote: 'my own hint' } : rest
    }),
    translations: Object.fromEntries(
      base.vocab.map((entry) => [
        entry.id,
        {
          thai: 'คำ',
          verified: false,
          exampleEn: `We saw the ${entry.word} yesterday.`,
          exampleTh: 'ประโยคตัวอย่าง',
          exampleMark: entry.word,
        },
      ]),
    ),
  }
}

/** A fetch that serves the given JSON by URL, and 404s otherwise. */
export function fakeFetch(files: Record<string, unknown>): typeof fetch {
  return (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return Promise.resolve(
      url in files
        ? new Response(JSON.stringify(files[url]), { status: 200 })
        : new Response('missing', { status: 404 }),
    )
  }
}

export type { LoadedVocab }
