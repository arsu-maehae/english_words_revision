// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { makeEntry } from '../../src/lib/vocab/testFixtures.ts'
import type { TranslationMap } from '../../src/types/translation.ts'
import type { Level, ListId, VocabEntry } from '../../src/types/vocab.ts'
import { drawSample, EXTRA_TITLE, formatSample, hasAnswers, meaningCount } from './sample.ts'

/** 40 words in each deck; in turn they list 1, 2, 3 and 4 meanings. */
function fixture() {
  const decks: [ListId, Level][] = [
    ['3000', 'A1'],
    ['3000', 'A2'],
    ['3000', 'B1'],
    ['3000', 'B2'],
    ['5000', 'B2'],
    ['5000', 'C1'],
  ]
  const vocab: VocabEntry[] = []
  const translations: TranslationMap = {}
  for (const [list, level] of decks) {
    for (let i = 0; i < 40; i++) {
      const word = `${level.toLowerCase()}w${String(i).padStart(2, '0')}`
      const entry = makeEntry({ word, list, level, id: `${list}-${word}-n` })
      vocab.push(entry)
      translations[entry.id] = {
        thai: Array.from({ length: (i % 4) + 1 }, () => 'คำ').join(', '),
        exampleEn: `A ${word}.`,
        exampleTh: 'ตัวอย่าง',
        verified: false,
      }
    }
  }
  return { vocab, translations }
}

const { vocab, translations } = fixture()
const ids = (groups: ReturnType<typeof drawSample>) =>
  groups.map((group) => group.rows.map((row) => row.entry.id))
const extraOf = (groups: ReturnType<typeof drawSample>) =>
  groups.find((group) => group.title === EXTRA_TITLE)?.rows ?? []

describe('determinism', () => {
  it('gives the same sheet for the same seed, whatever order the words come in', () => {
    const sheet = formatSample(drawSample(vocab, translations), { seed: 1, perGroup: 20 })
    const reversed = drawSample([...vocab].reverse(), translations)
    expect(formatSample(reversed, { seed: 1, perGroup: 20 })).toBe(sheet)
  })

  it('gives a different sample for a different seed', () => {
    expect(ids(drawSample(vocab, translations, { seed: 2 }))).not.toEqual(
      ids(drawSample(vocab, translations, { seed: 1 })),
    )
  })
})

describe('stratification', () => {
  const groups = drawSample(vocab, translations)

  it('takes 20 from each of the six decks, and 30 extra', () => {
    expect(groups.map((group) => [group.title, group.rows.length])).toEqual([
      ['Oxford 3000 · A1', 20],
      ['Oxford 3000 · A2', 20],
      ['Oxford 3000 · B1', 20],
      ['Oxford 3000 · B2', 20],
      ['Oxford 5000 · B1–B2', 20],
      ['Oxford 5000 · C1', 20],
      [EXTRA_TITLE, 30],
    ])
    expect(new Set(ids(groups).flat()).size).toBe(150)
  })

  it('keeps each deck to its own list and level', () => {
    for (const { entry } of groups[4]?.rows ?? []) {
      expect([entry.list, entry.level]).toEqual(['5000', 'B2'])
    }
  })

  it('draws the extra words from those with 2 or 3 meanings only', () => {
    for (const { translation } of extraOf(groups)) {
      expect([2, 3]).toContain(meaningCount(translation.thai))
    }
  })

  it('follows --per-group, and takes all of a group that is too small', () => {
    expect(drawSample(vocab, translations, { perGroup: 5 })[0]?.rows).toHaveLength(5)
    expect(drawSample(vocab, translations, { perGroup: 99 })[0]?.rows).toHaveLength(40)
  })
})

describe('verified words', () => {
  const before = drawSample(vocab, translations)
  const [first] = ids(before)[0] ?? []
  const checked: TranslationMap = {
    ...translations,
    ...Object.fromEntries(
      Object.entries(translations)
        .filter(([id]) => id === first)
        .map(([id, entry]) => [id, { ...entry, verified: true }]),
    ),
  }

  it('are never drawn', () => {
    expect(ids(drawSample(vocab, checked)).flat()).not.toContain(first)
    const all = Object.fromEntries(
      Object.entries(translations).map(([id, entry]) => [id, { ...entry, verified: true }]),
    )
    expect(ids(drawSample(vocab, all)).flat()).toEqual([])
  })

  it('make way for one other word, leaving the rest of the group as it was', () => {
    const was = ids(before)[0] ?? []
    const now = ids(drawSample(vocab, checked))[0] ?? []
    expect(now).toHaveLength(20)
    expect(was.filter((id) => !now.includes(id))).toEqual([first])
  })
})

it('counts meanings, not the commas inside their notes', () => {
  expect(meaningCount('แมว')).toBe(1)
  expect(meaningCount('แก้ว, กระจก')).toBe(2)
  expect(meaningCount('ป้า (พี่สาวของพ่อ, แม่), น้า, อา')).toBe(3)
})

describe('the sheet', () => {
  const groups = drawSample(
    [makeEntry({ id: '3000-bank-n', word: 'bank', posRaw: 'n.', note: 'money' })],
    { '3000-bank-n': { thai: 'ธนาคาร | แบงก์', exampleEn: 'A bank.', verified: false } },
  )
  const sheet = formatSample(groups, { seed: 1, perGroup: 20 })
  const row = sheet.split('\n').find((text) => text.startsWith('| 3000-bank-n')) ?? ''

  it('shows the word with its part of speech and note, and three empty columns', () => {
    expect(sheet).toContain('| Meaning OK? | Example OK? | Sounds natural? |')
    expect(row).toBe('| 3000-bank-n | bank (n., money) | ธนาคาร \\| แบงก์ | A bank. |  |  |  |  |')
  })

  it('knows when someone has written in it', () => {
    expect(hasAnswers(sheet)).toBe(false)
    expect(hasAnswers(sheet.replace(row, row.replace(/ {2}\|$/, ' yes |')))).toBe(true)
  })
})
