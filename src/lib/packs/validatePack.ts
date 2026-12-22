import { LEVELS } from '../../types/vocab.ts'
import { validateTranslations } from '../translations/validateTranslations.ts'
import { ResourceLoadError } from '../resource/fetchJson.ts'
import { validateVocab } from '../vocab/validateVocab.ts'
import { PACK_FORMAT, type LocalPack } from './types.ts'

/** A pack file failed validation. */
export class PackLoadError extends ResourceLoadError {
  override name = 'PackLoadError'
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value !== ''

/**
 * Check a pack file: its own fields, its vocabulary (as for the Oxford file),
 * its Thai, and that everything belongs together. Throws a PackLoadError that
 * names the first problem.
 */
export function validatePack(json: unknown): LocalPack {
  if (!isRecord(json)) throw new PackLoadError('The pack is not an object')
  if (json.format !== PACK_FORMAT) {
    throw new PackLoadError(
      `The pack has format ${String(json.format)}, not ${String(PACK_FORMAT)}`,
    )
  }
  const { id, list, listLabel, decks, vocab, translations } = json
  if (!isNonEmptyString(id) || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    throw new PackLoadError('The pack has no usable "id"')
  }
  const where = `Pack "${id}"`
  if (!isNonEmptyString(list)) throw new PackLoadError(`${where} has no "list"`)
  if (!isNonEmptyString(listLabel)) throw new PackLoadError(`${where} has no "listLabel"`)
  if (!Array.isArray(decks)) throw new PackLoadError(`${where} has no "decks" list`)
  if (!Array.isArray(vocab)) throw new PackLoadError(`${where} has no "vocab" list`)

  const loadedVocab = (() => {
    try {
      return validateVocab(vocab, vocab.length)
    } catch (cause) {
      throw new PackLoadError(`${where}: ${cause instanceof Error ? cause.message : 'bad vocab'}`, {
        cause,
      })
    }
  })()
  const stray = loadedVocab.entries.find((entry) => entry.list !== list)
  if (stray) throw new PackLoadError(`${where}: entry "${stray.id}" is not in list "${list}"`)

  const loadedTranslations = (() => {
    try {
      return validateTranslations(translations)
    } catch (cause) {
      throw new PackLoadError(`${where}: ${cause instanceof Error ? cause.message : 'bad Thai'}`, {
        cause,
      })
    }
  })()
  const unknown = Object.keys(loadedTranslations.map).find(
    (wordId) => !loadedVocab.byId.has(wordId),
  )
  if (unknown !== undefined) {
    throw new PackLoadError(`${where}: Thai for "${unknown}", which is not in the pack`)
  }

  const checkedDecks = decks.map((deck: unknown, index) => {
    const label = `${where}: deck ${String(index)}`
    if (!isRecord(deck) || !isNonEmptyString(deck.id) || !isNonEmptyString(deck.name)) {
      throw new PackLoadError(`${label} needs an "id" and a "name"`)
    }
    const filter = deck.filter
    if (
      !isRecord(filter) ||
      filter.list !== list ||
      (filter.levels !== undefined &&
        !(
          Array.isArray(filter.levels) &&
          filter.levels.every((level: unknown) => (LEVELS as readonly unknown[]).includes(level))
        ))
    ) {
      throw new PackLoadError(
        `${label} needs a filter on list "${list}" and, if it has levels, known ones`,
      )
    }
    return deck as unknown as LocalPack['decks'][number]
  })

  return {
    format: PACK_FORMAT,
    id,
    list,
    listLabel,
    decks: checkedDecks,
    vocab: loadedVocab.entries,
    translations: loadedTranslations.map,
  }
}
