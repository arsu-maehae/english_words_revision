/**
 * `npm run examples:check`: list what is wrong with the example sentences of
 * every built data pack that has them. Exits with 1 if anything is.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { validatePack } from '../src/lib/packs/validatePack.ts'
import { checkExamples } from './vocab/checkExamples.ts'

const dir = path.resolve(import.meta.dirname, '..', 'src', 'data', 'local')
const folders = existsSync(dir) ? readdirSync(dir) : []

for (const folder of folders) {
  const file = path.join(dir, folder, 'pack.json')
  if (!existsSync(file)) continue
  const pack = validatePack(JSON.parse(readFileSync(file, 'utf8')) as unknown)
  if (!Object.values(pack.translations).some((entry) => entry.exampleEn !== undefined)) {
    console.log(`${folder}: no examples`)
    continue
  }
  const problems = checkExamples(pack.vocab, pack.translations)
  console.log(
    `${folder}: ${String(pack.vocab.length)} entries, ${String(problems.length)} problem(s)`,
  )
  for (const { id, problem } of problems) console.log(`  ${id}: ${problem}`)
  if (problems.length > 0) process.exitCode = 1
}
