import { makePack } from './testFixtures.ts'
import { PackLoadError, validatePack } from './validatePack.ts'

describe('validatePack', () => {
  it('accepts a pack and returns it', () => {
    const pack = makePack('extra', 2)
    const result = validatePack(JSON.parse(JSON.stringify(pack)))
    expect(result.id).toBe('extra')
    expect(result.vocab).toHaveLength(2)
    expect(Object.keys(result.translations)).toHaveLength(2)
    expect(result.decks[0]?.filter).toEqual({ list: 'extra', levels: ['C1'] })
  })

  it('accepts a pack whose deck has no levels and whose entries have none', () => {
    const pack = makePack('extra', 2, {
      decks: [{ id: 'extra', name: 'Extra', filter: { list: 'extra' } }],
    })
    pack.vocab = pack.vocab.map((entry) => {
      const { level: _level, ...rest } = entry
      return rest
    })
    const result = validatePack(JSON.parse(JSON.stringify(pack)))
    expect(result.decks[0]?.filter).toEqual({ list: 'extra' })
    expect(result.vocab.every((entry) => entry.level === undefined)).toBe(true)
  })

  interface RawDeck {
    id?: unknown
    name?: unknown
    filter: { list: unknown; levels?: unknown }
  }
  interface Raw {
    format: unknown
    id?: unknown
    list?: unknown
    listLabel?: unknown
    decks?: RawDeck[]
    vocab?: { list: unknown; pos: unknown }[]
    translations: Record<string, { thai: unknown; verified: unknown }>
  }
  const deck = (patch: { name?: unknown; filter?: Partial<RawDeck['filter']> }): RawDeck => ({
    id: 'extra-c1',
    name: 'Extra',
    ...patch,
    filter: { list: 'extra', levels: ['C1'], ...patch.filter },
  })
  const bad: [string, (pack: Raw) => void, RegExp][] = [
    [
      'another format',
      (p) => {
        p.format = 2
      },
      /format 2/,
    ],
    [
      'no id',
      (p) => {
        delete p.id
      },
      /"id"/,
    ],
    [
      'an id with capitals',
      (p) => {
        p.id = 'Extra'
      },
      /"id"/,
    ],
    [
      'no list',
      (p) => {
        delete p.list
      },
      /"list"/,
    ],
    [
      'no label',
      (p) => {
        delete p.listLabel
      },
      /"listLabel"/,
    ],
    [
      'no decks',
      (p) => {
        delete p.decks
      },
      /"decks"/,
    ],
    [
      'no vocab',
      (p) => {
        delete p.vocab
      },
      /"vocab"/,
    ],
    [
      'an entry of another list',
      (p) => {
        if (p.vocab?.[1]) p.vocab[1].list = 'other'
      },
      /not in list "extra"/,
    ],
    [
      'an invalid entry',
      (p) => {
        if (p.vocab?.[0]) p.vocab[0].pos = []
      },
      /"pos"/,
    ],
    [
      'Thai for a word it does not have',
      (p) => {
        p.translations.nope = { thai: 'ก', verified: false }
      },
      /"nope"/,
    ],
    [
      'Thai that is not valid',
      (p) => {
        p.translations['extra-0001'] = { thai: '', verified: false }
      },
      /thai/i,
    ],
    [
      'a deck on another list',
      (p) => {
        p.decks = [deck({ filter: { list: 'other' } })]
      },
      /filter on list "extra"/,
    ],
    [
      'a deck with an unknown level',
      (p) => {
        p.decks = [deck({ filter: { levels: ['Z9'] } })]
      },
      /known ones/,
    ],
    [
      'a deck with no name',
      (p) => {
        p.decks = [deck({ name: undefined })]
      },
      /"name"/,
    ],
  ]
  it.each(bad)('refuses %s', (_name, mutate, message) => {
    const pack = JSON.parse(JSON.stringify(makePack('extra', 2))) as Raw
    mutate(pack)
    expect(() => validatePack(pack)).toThrow(PackLoadError)
    expect(() => validatePack(pack)).toThrow(message)
  })

  it.each([null, 'x', [], 5])('refuses %j', (value) => {
    expect(() => validatePack(value)).toThrow(PackLoadError)
  })
})
