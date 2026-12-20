// @vitest-environment node
/**
 * Guards the rule that private local data never enters the repository: no
 * file that git tracks, or would pick up with `git add -A`, may hold it, and
 * no such path may be its source. It asks git for that list, so it checks what
 * a commit would contain (and what CI has checked out), not everything that
 * happens to be on disk: the ignored local data itself is never looked at.
 *
 * The patterns are assembled from pieces so that this file does not contain
 * them itself, and no file is exempt.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '..')

/** Text that must not appear in any tracked file (case does not matter). */
export const FORBIDDEN_CONTENT = [['ielts', 'c1', ''].join('-'), ['Inter', 'pass'].join('')]
/** Paths that must not be tracked. */
export const FORBIDDEN_PATHS = [new RegExp(['ielts', 'c1'].join('_'), 'i'), /\.ielts\./i]

interface TrackedFile {
  path: string
  content: Buffer
}

/** What is wrong with these files, as readable lines. Pure, so it can be tested. */
export function findViolations(files: readonly TrackedFile[]): string[] {
  const problems: string[] = []
  for (const file of files) {
    for (const pattern of FORBIDDEN_PATHS) {
      if (pattern.test(file.path))
        problems.push(`${file.path}: the path matches ${String(pattern)}`)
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
  const [content1, content2] = FORBIDDEN_CONTENT as [string, string]

  it('accepts ordinary files', () => {
    expect(
      findViolations([file('a.ts', 'const x = 1'), file('docs/a.md', 'local data packs')]),
    ).toEqual([])
  })

  it.each([content1, content2])('finds %s in a file, whatever the case', (needle) => {
    expect(findViolations([file('a.ts', `x ${needle.toUpperCase()}0001 y`)])).toHaveLength(1)
    expect(findViolations([file('a.ts', `x ${needle} y`)])).toHaveLength(1)
  })

  it('finds it in a binary file too', () => {
    const content = Buffer.concat([
      Buffer.from([0, 1, 2, 255]),
      Buffer.from(content2),
      Buffer.from([0]),
    ])
    expect(findViolations([{ path: 'a.png', content }])).toHaveLength(1)
  })

  it.each([
    'data/raw/' + ['ielts', 'c1'].join('_') + '.csv',
    'x.' + 'ielts' + '.json',
    'src/data/vocab.' + 'ielts' + '.json',
  ])('refuses the tracked path %s', (name) => {
    expect(findViolations([file(name, 'harmless')])).toHaveLength(1)
  })

  it('does not mind a path that merely resembles the source', () => {
    expect(findViolations([file('scripts/vocab/numberedCsv.ts', 'ok')])).toEqual([])
  })
})

describe('the files of this repository', () => {
  it('hold no private local data, and none has such a path', () => {
    const files = trackedFiles()
    expect(files.length).toBeGreaterThan(100) // git really listed the repository
    expect(findViolations(files)).toEqual([])
  })
})
