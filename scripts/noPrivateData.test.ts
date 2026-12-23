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
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compareIdiomCsv } from './vocab/bookCompare.ts'
import { findCopiedText, readPrivateCells } from './vocab/bookText.ts'

const root = path.resolve(import.meta.dirname, '..')

/**
 * The local data packs that are published on purpose (docs/local-packs.md):
 * their sources, built file and report may be tracked, and CI builds them
 * into the deployed site. Any other folder under `data/local/` is private.
 * Adding an id here is a decision about a third party's data: also add its
 * notice to the README and to the About text in Settings.
 */
export const PUBLIC_PACKS: readonly string[] = ['ielts', 'ielts-reading', 'idioms']

/** The files of the Idiom pack: compared with the private text idiom by idiom, not word for word. */
const IDIOM_PACK_FILES = /^(?:src\/)?data\/(?:local|reports\/local)\/idioms(?:[/.]|$)/

/**
 * Ordinary sentences that happen to be in both the private text and older files of this
 * repository (written long before the private file was seen). Not copying.
 */
const ORDINARY_RUNS: readonly string[] = ['I work six days a week']

/** What the README must say about each public pack (checked below). */
export const PACK_NOTICES: Readonly<Record<string, readonly string[]>> = {
  ielts: ['interpass.in.th', 'not covered by the MIT'],
  'ielts-reading': ['One-Ielts', 'own word list', 'AI-written'],
  idioms: ['Idiom', 'own word list of common idioms', 'AI-written'],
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
  // Copyrighted source files kept only to check our own text against (data/private/).
  /(^|\/)data\/private\//i,
  /(^|\/)book-idioms\.[a-z]+$/i,
  /(^|\/)[a-z_-]*idioms_\d+\.[a-z]+$/i,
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
        file('data/local/idioms/source.csv', 'no,idiom'),
        file('data/local/idioms/pack.json', '{}'),
        file('src/data/local/idioms/pack.json', '{}'),
        file('data/reports/local/idioms.md', '# report'),
      ]),
    ).toEqual([])
  })

  it.each([
    'data/private/book-idioms.csv',
    'data/private/anything.txt',
    'book-idioms.csv',
    'docs/book-idioms.csv',
    'some_idioms_800.csv',
    'x/some_idioms_800.csv',
  ])('refuses the private source file %s wherever it is', (name) => {
    expect(findViolations([file(name, 'harmless')]).length).toBeGreaterThan(0)
  })

  it('refuses a pack that is not public, whatever its files are called', () => {
    expect(findViolations([file('data/local/secret-list/source.csv', 'no,word')])).toHaveLength(1)
    expect(findViolations([file('src/data/local/secret-list/pack.json', '{}')])).toHaveLength(1)
    expect(findViolations([file('data/reports/local/secret-list.md', '#')])).toHaveLength(1)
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

  // Where the private source file exists (the owner's machine, not CI), no tracked
  // file may hold a sentence or definition of it. CI cannot read it: there the
  // path rules above are what stop it entering a commit.
  const privateCells = readPrivateCells(path.join(root, 'data', 'private'))
  it.runIf(privateCells.length > 0)('share no run of 6 words with the private text', () => {
    expect(
      findCopiedText(files, privateCells, { exempt: IDIOM_PACK_FILES, allowed: ORDINARY_RUNS }),
    ).toEqual([])
  })

  // The Idiom pack's files hold the idioms themselves, which the private text has too, so
  // they are compared with each idiom left out: our definitions and examples must neither
  // equal the private ones nor share a run of 6 words with any of them.
  const idiomSource = path.join(root, 'data', 'local', 'idioms', 'source.csv')
  const privateIdioms = path.join(root, 'data', 'private', 'book-idioms.csv')
  it.runIf(existsSync(idiomSource) && existsSync(privateIdioms))(
    'hold Idiom definitions and examples that are our own words',
    () => {
      const { report } = compareIdiomCsv(
        readFileSync(idiomSource, 'utf8'),
        readFileSync(privateIdioms, 'utf8'),
      )
      expect(report.failures).toEqual([])
      expect(report.maxRun).toBeLessThan(6)
    },
  )

  it('keeps the private source folder out of git, so `git add` cannot stage it', () => {
    const ignored = execFileSync('git', ['check-ignore', '--no-index', 'data/private/x.csv'], {
      cwd: root,
    })
    expect(ignored.toString('utf8').trim()).toBe('data/private/x.csv')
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

describe('findCopiedText', () => {
  const file = (name: string, text: string) => ({ path: name, content: Buffer.from(text) })
  // Made up for the test: not from any real source.
  const cells = ['The purple walrus juggled seven tiny lanterns.', 'short one', 'No.']

  it('finds a whole sentence, whatever the case and punctuation', () => {
    const found = findCopiedText(
      [file('a.md', 'He said: the PURPLE walrus, juggled seven tiny lanterns! Then left.')],
      cells,
    )
    expect(found).toEqual(['a.md: shares a run of 6 or more words with the private text'])
  })

  it('finds a run of 6 words from the middle of a sentence', () => {
    expect(
      findCopiedText(
        [file('a.md', 'Today a purple walrus juggled seven tiny lanterns, said Ann.')],
        cells,
      ),
    ).toHaveLength(1)
  })

  it('does not mind a run of 5 words, or short cells', () => {
    expect(
      findCopiedText(
        [file('a.md', 'short one. The purple walrus juggled, and seven tiny lanterns hung there.')],
        cells,
      ),
    ).toEqual([])
    expect(findCopiedText([file('a.md', 'walrus juggled seven tiny lanterns')], cells)).toEqual([])
  })

  it('finds it in a binary-ish file and with curly apostrophes made straight', () => {
    expect(
      findCopiedText(
        [
          {
            path: 'x.bin',
            content: Buffer.concat([Buffer.from([0, 255]), Buffer.from(cells[0] ?? '')]),
          },
        ],
        cells,
      ),
    ).toHaveLength(1)
    expect(
      findCopiedText(
        [file('a.ts', 'it’s the cat’s eleventh birthday party today')],
        ["it's the cat's eleventh birthday party today"],
      ),
    ).toHaveLength(1)
  })

  it('lets an ordinary run through when it is allowed, and skips exempt paths', () => {
    const text = 'Then the purple walrus juggled seven tiny lanterns.'
    expect(
      findCopiedText([file('a.md', text)], cells, {
        allowed: ['purple walrus juggled seven tiny'],
      }),
    ).toHaveLength(1) // the other windows of the sentence still match
    expect(
      findCopiedText([file('a.md', text)], ['purple walrus juggled seven tiny'], {
        allowed: ['purple walrus juggled seven tiny'],
      }),
    ).toEqual([])
    expect(findCopiedText([file('packs/p.json', text)], cells, { exempt: /^packs\// })).toEqual([])
  })

  it('does not look inside the private folder itself', () => {
    expect(findCopiedText([file('data/private/x.csv', cells[0] ?? '')], cells)).toEqual([])
  })
})
