import html from '../../../index.html?raw'
import { isDark, THEME_STORAGE_KEY } from './theme.ts'
import type { Theme } from '../../types/settings.ts'

/** The script that index.html runs before the first paint. */
const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''

const run = () => {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- our own file, run as the browser would
  const inline = new Function(script) as () => void
  inline()
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  document.documentElement.classList.remove('dark')
})

describe('isDark', () => {
  it('follows the system only when set to', () => {
    expect(isDark('system', true)).toBe(true)
    expect(isDark('system', false)).toBe(false)
    expect(isDark('light', true)).toBe(false)
    expect(isDark('dark', false)).toBe(true)
  })
})

describe('the script in index.html', () => {
  const cases: [Theme | null, boolean][] = [
    [null, false],
    [null, true],
    ['system', false],
    ['system', true],
    ['light', false],
    ['light', true],
    ['dark', false],
    ['dark', true],
  ]

  it.each(cases)('matches isDark for stored %s, system dark %s', (stored, systemDark) => {
    vi.stubGlobal('matchMedia', () => ({ matches: systemDark }))
    if (stored !== null) localStorage.setItem(THEME_STORAGE_KEY, stored)
    run()
    expect(document.documentElement.classList.contains('dark')).toBe(
      isDark(stored ?? 'system', systemDark),
    )
  })

  it('runs before the app, in the head', () => {
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('</head>'))
  })
})
