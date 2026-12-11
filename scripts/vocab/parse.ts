import Papa from 'papaparse'
import { LEVELS, type Level, type ListId } from '../../src/types/vocab.ts'
import { DataError } from './errors.ts'
import type { InvalidRow, ParsedRow, ParseResult } from './types.ts'

export const EXPECTED_HEADER = ['word', 'pos', 'level', 'list', 'note'] as const

function isLevel(value: string): value is Level {
  return (LEVELS as readonly string[]).includes(value)
}

/**
 * Parse one Oxford CSV. Invalid rows are collected rather than thrown, so the
 * report can show all of them at once. Structural problems (bad header,
 * malformed CSV) throw a DataError.
 */
export function parseCsv(text: string, expectedList: ListId): ParseResult {
  const withoutBom = text.startsWith('﻿') ? text.slice(1) : text
  const result = Papa.parse<Record<string, string>>(withoutBom, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
    transform: (value) => value.trim(),
  })

  const firstError = result.errors[0]
  if (firstError) {
    const where = firstError.row === undefined ? '' : ` (data row ${String(firstError.row + 1)})`
    throw new DataError(`Malformed CSV for list ${expectedList}${where}: ${firstError.message}`)
  }
  const fields = result.meta.fields ?? []
  if (fields.join(',') !== EXPECTED_HEADER.join(',')) {
    throw new DataError(
      `Unexpected CSV header for list ${expectedList}: got "${fields.join(',')}", ` +
        `expected "${EXPECTED_HEADER.join(',')}"`,
    )
  }

  const rows: ParsedRow[] = []
  const invalid: InvalidRow[] = []

  result.data.forEach((fieldsOfRow, index) => {
    const row = index + 1
    const word = fieldsOfRow.word ?? ''
    const pos = fieldsOfRow.pos ?? ''
    const level = fieldsOfRow.level ?? ''
    const list = fieldsOfRow.list ?? ''
    const note = fieldsOfRow.note ?? ''

    let problem: string | undefined
    if (word === '') problem = 'empty word'
    else if (!isLevel(level)) problem = `invalid level "${level}" (expected ${LEVELS.join('/')})`
    else if (list !== expectedList) {
      problem = `list column "${list}" does not match file list "${expectedList}"`
    }

    if (problem !== undefined || !isLevel(level)) {
      invalid.push({
        list: expectedList,
        row,
        reason: problem ?? 'invalid row',
        fields: fieldsOfRow,
      })
      return
    }
    rows.push({ list: expectedList, row, word, pos, level, note: note === '' ? undefined : note })
  })

  return { rows, invalid, rowsRead: result.data.length }
}
