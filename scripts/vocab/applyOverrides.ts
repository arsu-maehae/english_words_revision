import { LISTS, type ListId } from '../../src/types/vocab.ts'
import { DataError } from './errors.ts'
import { FLAG_OVERRIDDEN, withFlag } from './flags.ts'
import { normalizePos } from './normalizePos.ts'
import type { AppliedOverride, Override, OverrideDrop, WorkingEntry } from './types.ts'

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

function parseSet(value: unknown, where: string): NonNullable<Override['set']> {
  if (!isRecord(value)) throw new DataError(`${where} must be an object`)
  const known = ['word', 'pos', 'note']
  for (const key of Object.keys(value)) {
    if (!known.includes(key)) {
      throw new DataError(`${where}: unknown field "${key}" (allowed: ${known.join(', ')})`)
    }
  }
  const set = {
    word: optionalString(value, 'word', where),
    pos: optionalString(value, 'pos', where),
    note: optionalString(value, 'note', where),
  }
  if (set.word === undefined && set.pos === undefined && set.note === undefined) {
    throw new DataError(`${where} must change "word", "pos" and/or "note"`)
  }
  return set
}

/** Validate the parsed contents of data/overrides.json. */
export function parseOverrides(json: unknown): Override[] {
  if (!Array.isArray(json)) throw new DataError('overrides must be a JSON array')
  const seen = new Set<string>()
  return json.map((item: unknown, index): Override => {
    const where = `overrides[${String(index)}]`
    if (!isRecord(item)) throw new DataError(`${where} must be an object`)
    const { match } = item
    if (!isRecord(match)) throw new DataError(`${where}.match must be an object`)

    const list = requireString(match, 'list', `${where}.match`)
    if (!(LISTS as readonly string[]).includes(list)) {
      throw new DataError(`${where}.match.list must be one of ${LISTS.join(', ')}`)
    }
    const word = requireString(match, 'word', `${where}.match`)
    const pos = requireString(match, 'pos', `${where}.match`)
    const occurrence = match.occurrence
    if (
      occurrence !== undefined &&
      (typeof occurrence !== 'number' || !Number.isInteger(occurrence) || occurrence < 1)
    ) {
      throw new DataError(`${where}.match.occurrence must be a positive integer`)
    }

    if ((item.set === undefined) === (item.drop === undefined)) {
      throw new DataError(`${where} must have exactly one of "set" and "drop"`)
    }
    if (item.drop !== undefined && item.drop !== true) {
      throw new DataError(`${where}.drop must be true`)
    }
    const reason = requireString(item, 'reason', where)

    const key = JSON.stringify([list, word, pos, occurrence ?? null])
    if (seen.has(key)) throw new DataError(`${where} duplicates an earlier override for ${key}`)
    seen.add(key)

    return {
      match: {
        list: list as ListId,
        word,
        pos,
        ...(occurrence === undefined ? {} : { occurrence }),
      },
      ...(item.set === undefined
        ? { drop: true as const }
        : { set: parseSet(item.set, `${where}.set`) }),
      reason,
    }
  })
}

function describeMatch({ match }: Override): string {
  const occurrence =
    match.occurrence === undefined ? '' : `, occurrence ${String(match.occurrence)}`
  return `list ${match.list}, word "${match.word}", pos "${match.pos}"${occurrence}`
}

/**
 * Apply manual corrections, matched on list + raw word + raw pos (the values
 * as they appear in the CSV).
 *
 * - If several rows match, `occurrence` (1-based, file order) must pick one;
 *   otherwise the build fails.
 * - Occurrences count the original rows, so overrides do not affect each other.
 * - An override that matches no row (or an occurrence out of range) fails, so
 *   the file cannot silently go stale.
 * - Two overrides may not target the same row.
 * - "set" changes word/pos/note; "drop" removes the row.
 */
export function applyOverrides(
  entries: readonly WorkingEntry[],
  overrides: readonly Override[],
): { entries: WorkingEntry[]; applied: AppliedOverride[]; dropped: OverrideDrop[] } {
  const targets = new Map<number, Override>()

  for (const override of overrides) {
    const { list, word, pos, occurrence } = override.match
    const hits: number[] = []
    entries.forEach((entry, index) => {
      if (entry.list === list && entry.rawWord === word && entry.rawPos === pos) hits.push(index)
    })

    if (hits.length === 0) {
      throw new DataError(
        `Stale override: no row matches ${describeMatch(override)} (reason: ${override.reason})`,
      )
    }
    if (occurrence === undefined && hits.length > 1) {
      const rows = hits.map((index) => entries[index]?.row).join(', ')
      throw new DataError(
        `Ambiguous override: ${describeMatch(override)} matches ${String(hits.length)} rows ` +
          `(data rows ${rows}). Add "occurrence" (1-${String(hits.length)}) to select one.`,
      )
    }
    const target = hits[(occurrence ?? 1) - 1]
    if (target === undefined) {
      throw new DataError(
        `Stale override: ${describeMatch(override)} but only ${String(hits.length)} row(s) match ` +
          `(reason: ${override.reason})`,
      )
    }
    if (targets.has(target)) {
      throw new DataError(
        `Conflicting overrides: more than one override targets data row ${String(entries[target]?.row)} ` +
          `(${describeMatch(override)})`,
      )
    }
    targets.set(target, override)
  }

  const result: WorkingEntry[] = []
  const applied: AppliedOverride[] = []
  const dropped: OverrideDrop[] = []

  entries.forEach((entry, index) => {
    const override = targets.get(index)
    if (override === undefined) {
      result.push(entry)
      return
    }
    applied.push({
      override,
      target: {
        row: entry.row,
        word: entry.word,
        posRaw: entry.posRaw,
        level: entry.level,
        note: entry.note,
      },
    })
    if (override.drop) {
      dropped.push({ entry, reason: override.reason })
      return
    }

    let updated: WorkingEntry = withFlag(entry, FLAG_OVERRIDDEN)
    const set = override.set
    if (set?.word !== undefined) updated = { ...updated, word: set.word }
    if (set?.note !== undefined) updated = { ...updated, note: set.note }
    if (set?.pos !== undefined) {
      updated = { ...updated, posRaw: set.pos, pos: normalizePos(set.pos) }
    }
    result.push(updated)
  })

  // Report in the order the overrides appear in the file.
  applied.sort((a, b) => overrides.indexOf(a.override) - overrides.indexOf(b.override))
  return { entries: result, applied, dropped }
}
