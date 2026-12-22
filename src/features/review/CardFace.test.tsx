/** The card of a data pack's words: template headwords and their examples. All made up. */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider } from '../../i18n/index.ts'
import type { DisplayEntry } from '../../lib/translations/displayEntry.ts'
import { makeEntry } from '../../lib/vocab/testFixtures.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import CardFace from './CardFace.tsx'
import type { CardView } from './useReviewSession.ts'

const entryWith = (example: Partial<DisplayEntry> = {}): DisplayEntry => ({
  thai: 'คำแปล',
  verified: false,
  edited: false,
  ...example,
})

function show(word: VocabEntry, entry: DisplayEntry, onSpeak = vi.fn()) {
  const view: CardView = {
    word,
    entry,
    direction: 'en-th',
    kind: 'new',
    revealed: true,
    intervals: { 1: 1, 2: 2, 3: 3, 4: 4 },
  }
  return render(
    <I18nProvider>
      <CardFace view={view} onSpeak={onSpeak} onReveal={vi.fn()} />
    </I18nProvider>,
  )
}

const highlighted = (container: HTMLElement) =>
  [...container.querySelectorAll('mark')].map((mark) => mark.textContent)

describe('a card with an example', () => {
  it('highlights an inflected verb, between the Thai and the Thai example', () => {
    const word = makeEntry({ word: 'zig', pos: ['verb'] })
    const { container } = show(
      word,
      entryWith({
        exampleEn: 'They zigged past the old zigzag gate.',
        exampleTh: 'ประโยคไทย',
        exampleMark: 'zigged',
      }),
    )
    expect(highlighted(container)).toEqual(['zigged'])
    const text = container.textContent
    expect(text.indexOf('คำแปล')).toBeLessThan(text.indexOf('They zigged'))
    expect(text.indexOf('They zigged')).toBeLessThan(text.indexOf('ประโยคไทย'))
  })

  it('highlights a phrase whose "sth" the sentence fills in, and says "something"', async () => {
    const onSpeak = vi.fn()
    const word = makeEntry({ word: 'zig off sth', speech: 'zig off something', pos: ['phrase'] })
    const { container } = show(
      word,
      entryWith({ exampleEn: 'We zigged off the last page quickly.', exampleMark: 'zigged off' }),
      onSpeak,
    )
    expect(highlighted(container)).toEqual(['zigged off'])
    await userEvent.click(screen.getByRole('button', { name: 'Pronounce zig off sth' }))
    expect(onSpeak).toHaveBeenCalledExactlyOnceWith('zig off something')
  })

  it('highlights both halves of a split phrase, not the words between', () => {
    const word = makeEntry({
      word: 'zig sth off or zig off sth',
      display: 'zig sth off',
      also: ['zig off sth'],
      speech: 'zig something off',
      pos: ['phrase'],
    })
    const { container } = show(
      word,
      entryWith({ exampleEn: 'Please zig the meeting off today.', exampleMark: 'zig ... off' }),
    )
    expect(highlighted(container)).toEqual(['zig', 'off'])
    // The card shows the first form and lists the other; the source line is not shown.
    expect(screen.getByText('zig sth off')).toBeInTheDocument()
    expect(container).toHaveTextContent('also: zig off sth')
    expect(container).not.toHaveTextContent('zig sth off or zig off sth')
  })

  it('shows a slash template as it is, and reads one concrete form of it', async () => {
    const onSpeak = vi.fn()
    const word = makeEntry({
      word: 'the red/blue, etc. zag',
      speech: 'the red zag',
      pos: ['phrase'],
    })
    const { container } = show(
      word,
      entryWith({ exampleEn: 'She works in the red zag.', exampleMark: 'the red zag' }),
      onSpeak,
    )
    expect(screen.getByText('the red/blue, etc. zag')).toBeInTheDocument()
    expect(highlighted(container)).toEqual(['the red zag'])
    await userEvent.click(screen.getByRole('button', { name: /^Pronounce/ }))
    expect(onSpeak).toHaveBeenCalledExactlyOnceWith('the red zag')
  })

  it('falls back to matching the headword when the span is not in the sentence', () => {
    const word = makeEntry({ word: 'zagging' })
    const { container } = show(
      word,
      entryWith({ exampleEn: 'He zagged left.', exampleMark: 'something else' }),
    )
    expect(highlighted(container)).toEqual(['zagged'])
  })
})

describe('a card with no example', () => {
  it('still shows the word and its meaning', () => {
    const word = makeEntry({ word: 'zig', sense: 'MADE UP' })
    const { container } = show(word, entryWith())
    expect(screen.getByText('zig')).toBeInTheDocument()
    expect(screen.getByText('คำแปล')).toBeInTheDocument()
    expect(container.querySelector('mark')).toBeNull()
  })
})

describe('a card of a list with no level', () => {
  const noLevel = (extra: Partial<VocabEntry> = {}) =>
    makeEntry({ word: 'zig', level: undefined, ...extra })

  it('shows the part of speech and no level badge', () => {
    const { container } = show(noLevel(), entryWith())
    expect(screen.getByText('noun')).toBeInTheDocument()
    expect(container.querySelector('[aria-label^="Level"]')).toBeNull()
  })

  it('still shows the level badge of a word that has one', () => {
    const { container } = show(makeEntry({ word: 'zig', level: 'B2' }), entryWith())
    expect(container.querySelector('[aria-label="Level B2"]')).not.toBeNull()
  })

  it('keeps the review note off the card, front and back', () => {
    const { container } = show(noLevel({ reviewNote: 'could also be a verb' }), entryWith())
    expect(container).not.toHaveTextContent('could also be a verb')
  })
})
