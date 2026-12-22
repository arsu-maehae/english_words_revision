// @vitest-environment node
/**
 * Guards the rule that private data never enters the repository: no file that
 * git tracks, or would pick up with `git add -A`, may be a secret or hold one,
 * and no local data pack may be tracked unless it is listed in PUBLIC_PACKS
 * below, on purpose, with its licence notice in the README. It asks git for
 * that list, so it checks what a commit would contain (and what CI has checked
 * out), not everything that happens to be on disk.
 *
 * Patterns that name secrets are assembled from pieces so that this file does
 * not contain them itself, and no file is exempt.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '..')

/**
 * The local data packs that are published on purpose (docs/local-packs.md):
 * their sources, built file and report may be tracked, and CI builds them
 * into the deployed site. Any other folder under `data/local/` is private.
 * Adding an id here is a decision about a third party's data: also add its
 * notice to the README and to the About text in Settings.
 */
export const PUBLIC_PACKS: readonly string[] = ['ielts', 'ielts-reading']

/** What the README must say about each public pack (checked below). */
export const PACK_NOTICES: Readonly<Record<string, readonly string[]>> = {
  ielts: ['interpass.in.th', 'not covered by the MIT'],
  'ielts-reading': ['One-Ielts', 'own word list', 'AI-written'],
}

/** Text that must not appear in any tracked file (case does not matter). */
export const FORBIDDEN_CONTENT = [
  // A Supabase service key is a server secret: only the public anon key may be here.
  ['service', 'role'].join('_'),
  // The same word inside a base64 token, at its three alignments.
  ['c2VydmljZV9', 'yb2xl'].join(''),
  ['NlcnZpY2Vf', 'cm9sZ'].join(''),
  ['zZXJ2aWNlX3', 'JvbGU'].join(''),
  ['sb', 'secret', ''].join('_'),
  // A private key file pasted in.
  ['PRIVATE', 'KEY-----'].join(' '),
]

/** Paths that must not be tracked (`.env.example` is the one exception, below). */
export const FORBIDDEN_PATHS = [
  /(^|\/)\.env($|\.)/i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)\.claude\/settings\.local\.json$/i,
]

/** A file that looks like `.env` but only documents the variables. */
const ALLOWED_PATHS = [/(^|\/)\.env\.example$/i]

/** The pack id in a path under one of the three local pack folders. */
const PACK_PATH = /^(?:src\/)?data\/(?:local|reports\/local)\/([^/.]+)(?:[/.]|$)/

interface TrackedFile {
  path: string
  content: Buffer
}

/** What is wrong with these files, as readable lines. Pure, so it can be tested. */
export function findViolations(
  files: readonly TrackedFile[],
  publicPacks: readonly string[] = PUBLIC_PACKS,
): string[] {
  const problems: string[] = []
  for (const file of files) {
    if (!ALLOWED_PATHS.some((pattern) => pattern.test(file.path))) {
      for (const pattern of FORBIDDEN_PATHS) {
        if (pattern.test(file.path))
          problems.push(`${file.path}: the path matches ${String(pattern)}`)
      }
    }
    const pack = PACK_PATH.exec(file.path)?.[1]
    if (pack !== undefined && !publicPacks.includes(pack)) {
      problems.push(`${file.path}: "${pack}" is a private pack and is not in PUBLIC_PACKS`)
    }
    const text = file.content.toString('latin1').toLowerCase()
    for (const needle of FORBIDDEN_CONTENT) {
      if (text.includes(needle.toLowerCase())) {
        problems.push(`${file.path}: contains "${needle}"`)
      }
    }
  }
  return problems
}

function trackedFiles(): TrackedFile[] {
  const listing = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      cwd: root,
      maxBuffer: 64 * 1024 * 1024,
    },
  )
  return listing
    .toString('utf8')
    .split('\0')
    .filter((name) => name !== '')
    .flatMap((name) => {
      try {
        return [{ path: name, content: readFileSync(path.join(root, name)) }]
      } catch {
        return [] // listed but deleted in the working tree: nothing to read
      }
    })
}

describe('findViolations', () => {
  const file = (name: string, text: string): TrackedFile => ({
    path: name,
    content: Buffer.from(text),
  })

  it('accepts ordinary files, a public pack and .env.example', () => {
    expect(
      findViolations([
        file('a.ts', 'const x = 1'),
        file('docs/a.md', 'local data packs'),
        file('.env.example', 'VITE_SUPABASE_URL='),
        file('data/local/ielts/pack.json', '{}'),
        file('data/local/ielts/source.csv', 'no,word'),
        file('src/data/local/ielts/pack.json', '{}'),
        file('data/reports/local/ielts.md', '# report'),
        file('data/local/ielts-reading/pack.json', '{}'),
        file('data/local/ielts-reading/source.csv', 'no,word'),
        file('src/data/local/ielts-reading/pack.json', '{}'),
        file('data/reports/local/ielts-reading.md', '# report'),
      ]),
    ).toEqual([])
  })

  it.each(['.env', '.env.local', '.env.production', 'app/.env', 'secrets/key.pem', 'a/b.p12'])(
    'refuses the tracked path %s',
    (name) => {
      expect(findViolations([file(name, 'harmless')])).toHaveLength(1)
    },
  )

  it('refuses the local Claude settings', () => {
    expect(findViolations([file('.claude/settings.local.json', '{}')])).toHaveLength(1)
  })

  it.each([
    'data/local/other/pack.json',
    'data/local/other/source.csv',
    'src/data/local/other/pack.json',
    'data/reports/local/other.md',
    'data/local/ielts-extra/pack.json',
    'data/local/ielts-reading-extra/pack.json',
    'src/data/local/ielts-readings/pack.json',
    'data/reports/local/ielts-reading-2.md',
  ])('refuses a pack that is not public: %s', (name) => {
    expect(findViolations([file(name, 'harmless')])).toHaveLength(1)
  })

  it('lets a pack through once it is listed as public', () => {
    expect(findViolations([file('data/local/other/pack.json', '{}')], ['other'])).toEqual([])
  })

  it.each(FORBIDDEN_CONTENT)('finds %s in a file, whatever the case', (needle) => {
    expect(findViolations([file('a.ts', `x ${needle.toUpperCase()}0001 y`)])).toHaveLength(1)
    expect(findViolations([file('a.ts', `x ${needle} y`)])).toHaveLength(1)
  })

  it('finds it in a binary file too', () => {
    const content = Buffer.concat([
      Buffer.from([0, 1, 2, 255]),
      Buffer.from(FORBIDDEN_CONTENT[0] ?? ''),
      Buffer.from([0]),
    ])
    expect(findViolations([{ path: 'a.png', content }])).toHaveLength(1)
  })

  it('does not mind a path that merely resembles a secret', () => {
    expect(
      findViolations([
        file('scripts/vocab/numberedCsv.ts', 'ok'),
        file('src/environment.ts', 'ok'),
        file('docs/env.md', 'ok'),
      ]),
    ).toEqual([])
  })
})

describe('the files of this repository', () => {
  const files = trackedFiles()

  it('hold no secrets, and only the public packs are tracked', () => {
    expect(files.length).toBeGreaterThan(100) // git really listed the repository
    expect(findViolations(files)).toEqual([])
  })

  it.each(PUBLIC_PACKS)('names the licence notice of the public pack "%s" in the README', (id) => {
    const readme = readFileSync(path.join(root, 'README.md'), 'utf8').toLowerCase()
    for (const phrase of PACK_NOTICES[id] ?? []) {
      expect(readme, `README.md must mention "${phrase}" (pack "${id}")`).toContain(
        phrase.toLowerCase(),
      )
    }
    expect(PACK_NOTICES[id], `PACK_NOTICES has no entry for "${id}"`).toBeDefined()
  })
})
