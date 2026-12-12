/**
 * Validate every data/translations/done/batch-NNN.json and merge them into
 * src/data/translations.th.json, plus data/reports/translations-report.md.
 * Exits non-zero (and writes no translations file) if any batch has errors.
 */
import path from 'node:path'
import { runBuild } from './translations/runBuild.ts'

if (!runBuild(path.resolve(import.meta.dirname, '..'))) process.exitCode = 1
