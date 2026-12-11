import { LISTS, type ListId } from '../../src/types/vocab.ts'
import { DataError } from './errors.ts'
import { FLAG_OVERRIDDEN, withFlag } from './flags.ts'
import { normalizePos } from './normalizePos.ts'
import type { AppliedOverride, Override, WorkingEntry } from './types.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireString(source: Record<string, unknown>, key: string, where: string): string {
  const value = source[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DataError(`${where}: "${key}" must be a non-empty string`)
  }
  return value
}

function optionalString(source: Record<string, unknown>, key: string, where: string) {
  return source[key] === undefined ? undefined : requireString(source, key, where)
}

/** Validate the parsed contents of data/overrides.json. */
export function parseOverrides(json: unknown): Override[] {
  if (!Array.isArray(json)) throw new DataError('overrides must be a JSON array')
  const seen = new Set<string>()
  return json.map((item: unknown, index): Override => {
    const where = `overrides[${String(index)}]`
    if (!isRecord(item)) throw new DataError(`${where} must be an object`)
    const { match, set } = item
    if (!isRecord(match)) throw new DataError(`${where}.match must be an object`)
    if (!isRecord(set)) throw new DataError(`${where}.set must be an object`)

    const list = requireString(match, 'list', `${where}.match`)
    if (!(LISTS as readonly string[]).includes(list)) {
      throw new DataError(`${where}.match.list must be one of ${LISTS.join(', ')}`)
    }
    const word = requireString(match, 'word', `${where}.match`)
    const pos = requireString(match, 'pos', `${where}.match`)
    const newWord = optionalString(set, 'word', `${where}.set`)
    const newPos = optionalString(set, 'pos', `${where}.set`)
    if (newWord === undefined && newPos === undefined) {
      throw new DataError(`${where}.set must change "word" and/or "pos"`)
    }
    const reason = requireString(item, 'reason', where)

    const key = JSON.stringify([list, word, pos])
    if (seen.has(key)) throw new DataError(`${where} duplicates an earlier override for ${key}`)
    seen.add(key)

    return {
      match: { list: list as ListId, word, pos },
      set: { word: newWord, pos: newPos },
      reason,
    }
  })
}

/**
 * Apply manual corrections, matched on list + raw word + raw pos (the values
 * as they appear in the CSV). An override that matches no row throws, so the
 * file cannot silently go stale.
 */
export function applyOverrides(
  entries: readonly WorkingEntry[],
  overrides: readonly Override[],
): { entries: WorkingEntry[]; applied: AppliedOverride[] } {
  const result = [...entries]
  const applied: AppliedOverride[] = []

  for (const override of overrides) {
    const matched: AppliedOverride['matched'] = []
    result.forEach((entry, index) => {
      const { list, word, pos } = override.match
      if (entry.list !== list || entry.rawWord !== word || entry.rawPos !== pos) return
      matched.push({ row: entry.row, word: entry.word, posRaw: entry.posRaw })

      let updated: WorkingEntry = withFlag(entry, FLAG_OVERRIDDEN)
      if (override.set.word !== undefined) updated = { ...updated, word: override.set.word }
      if (override.set.pos !== undefined) {
        updated = { ...updated, posRaw: override.set.pos, pos: normalizePos(override.set.pos) }
      }
      result[index] = updated
    })

    if (matched.length === 0) {
      const { list, word, pos } = override.match
      throw new DataError(
        `Stale override: no row matches list ${list}, word "${word}", pos "${pos}" ` +
          `(reason: ${override.reason})`,
      )
    }
    applied.push({ override, matched })
  }
  return { entries: result, applied }
}
