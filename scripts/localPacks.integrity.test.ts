// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { builtInDecksFor } from '../src/lib/decks/builtInDecks.ts'
import { getDeckWordIds } from '../src/lib/decks/deckWordIds.ts'
import { EXPECTED_VOCAB_COUNT } from '../src/lib/vocab/constants.ts'
import { mergePacks } from '../src/lib/vocab/mergePacks.ts'
import { validateVocab } from '../src/lib/vocab/validateVocab.ts'
import { validatePack } from '../src/lib/packs/validatePack.ts'
import { spokenForm } from '../src/lib/vocab/forms.ts'
import { checkExamples } from './vocab/checkExamples.ts'

/**
 * Checks the data packs that were built into src/data/local/<id>/pack.json: the
 * public ones (tracked) and any private one on this machine. It does nothing
 * where there is none.
 */
const root = path.resolve(import.meta.dirname, '..')
const packsDir = path.join(root, 'src', 'data', 'local')
const built = existsSync(packsDir)
  ? readdirSync(packsDir).filter((id) => existsSync(path.join(packsDir, id, 'pack.json')))
  : []

describe.runIf(built.length > 0)('the local data packs built here', () => {
  const base = validateVocab(
    JSON.parse(readFileSync(path.join(root, 'src/data/vocab.json'), 'utf8')) as unknown,
    EXPECTED_VOCAB_COUNT,
  )

  it.each(built)('pack %s is valid and merges into the vocabulary whole', (id) => {
    const pack = validatePack(
      JSON.parse(readFileSync(path.join(packsDir, id, 'pack.json'), 'utf8')) as unknown,
    )
    expect(pack.id).toBe(id)
    expect(pack.vocab.length).toBeGreaterThan(0)

    // No clash with an Oxford id, so mergePacks keeps it, and the Oxford words are untouched.
    const merged = mergePacks(base, [pack])
    expect(merged.packs.map((info) => info.id)).toEqual([id])
    expect(merged.entries).toHaveLength(EXPECTED_VOCAB_COUNT + pack.vocab.length)
    expect(merged.entries.slice(0, EXPECTED_VOCAB_COUNT)).toEqual(base.entries)

    // Every word has Thai, and sits in exactly one of the pack's decks.
    expect(Object.keys(pack.translations).sort()).toEqual(pack.vocab.map((e) => e.id).sort())
    const inDecks = builtInDecksFor(merged)
      .filter((deck) => pack.decks.some((own) => own.id === deck.id))
      .flatMap((deck) => getDeckWordIds(deck, merged))
    expect([...inDecks].sort()).toEqual(pack.vocab.map((e) => e.id).sort())
  })

  it.each(built)('pack %s: what is read aloud has no template notation', (id) => {
    const pack = validatePack(
      JSON.parse(readFileSync(path.join(packsDir, id, 'pack.json'), 'utf8')) as unknown,
    )
    const unread = pack.vocab
      .filter((entry) => /\b(sth|sb|etc)\b|[()/]/.test(spokenForm(entry)))
      .map((entry) => entry.id)
    expect(unread).toEqual([])
  })

  // A pack with examples has one for every entry, and every one passes the checks.
  it.each(built)('pack %s: its examples, if it has any, are complete and sound', (id) => {
    const pack = validatePack(
      JSON.parse(readFileSync(path.join(packsDir, id, 'pack.json'), 'utf8')) as unknown,
    )
    if (Object.values(pack.translations).every((entry) => entry.exampleEn === undefined)) return
    expect(checkExamples(pack.vocab, pack.translations)).toEqual([])
  })
})
