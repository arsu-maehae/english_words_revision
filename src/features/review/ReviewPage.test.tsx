import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Rating, State } from 'ts-fsrs'
import { cardRepo, db, settingsRepo, wordEditRepo } from '../../db/index.ts'
import { resetDatabase } from '../../db/test-utils.ts'
import { I18nProvider } from '../../i18n/index.ts'
import { formatInterval } from '../../lib/scheduler/formatInterval.ts'
import { GRADES, newStoredCard, rate, schedulerConfig } from '../../lib/scheduler/scheduler.ts'
import { createLoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { makeEntry, makeVocab } from '../../lib/vocab/testFixtures.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import type { TranslationEntry } from '../../types/translation.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import ReviewPage from './ReviewPage.tsx'

vi.mock('../../lib/vocab/useVocab.ts', () => ({ useVocab: vi.fn() }))
vi.mock('../../lib/translations/useTranslations.ts', () => ({ useTranslations: vi.fn() }))

const A1 = (id: string, word: string, extra: Partial<VocabEntry> = {}) =>
  makeEntry({ id: `3000-${id}`, word, level: 'A1', list: '3000', pos: ['noun'], ...extra })

const th = (thai: string, extra: Partial<TranslationEntry> = {}): TranslationEntry => ({
  thai,
  verified: false,
  ...extra,
})

function setData(entries: VocabEntry[], translations: Record<string, TranslationEntry>) {
  vi.mocked(useVocab).mockReturnValue({
    status: 'ready',
    data: makeVocab(entries),
    retry: vi.fn(),
  })
  vi.mocked(useTranslations).mockReturnValue({
    status: 'ready',
    data: createLoadedTranslations(translations),
    retry: vi.fn(),
  })
}

const CAT = A1('cat-n', 'cat', { note: 'animal' })
const CAT_TH = th('แมว', {
  exampleEn: 'The cats sleep all day.',
  exampleTh: 'แมวนอนทั้งวัน',
})

function renderReview(deckId = 'oxford-3000-a1') {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[`/review/${deckId}`]}>
        <Routes>
          <Route path="review/:deckId" element={<ReviewPage />} />
          <Route path="/" element={<p>home page</p>} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

const ratingButton = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })
const shownWord = () => document.querySelector('p[lang="en"]')?.textContent ?? ''
const showAnswer = () => screen.getByRole('button', { name: /^Show answer/ })
const stored = () => db.cards.toArray()
const logs = () => db.reviewLogs.toArray()

/** Wait for the first card to appear. */
async function ready() {
  await screen.findByRole('button', { name: /^Show answer/ })
}

beforeEach(async () => {
  await resetDatabase()
  await settingsRepo.ensure()
  setData([CAT], { [CAT.id]: CAT_TH })
})

describe('card front', () => {
  it('en-th: shows the word, its part of speech, level badge and sense note, but not the answer', async () => {
    renderReview()
    await ready()
    expect(shownWord()).toBe('cat')
    expect(screen.getByText('noun')).toBeInTheDocument()
    expect(screen.getByLabelText('Level A1')).toHaveTextContent('A1')
    expect(screen.getByText('(animal)')).toBeInTheDocument() // the note is on the FRONT
    expect(screen.queryByText('แมว')).not.toBeInTheDocument()
    expect(screen.queryByText(/sleep/)).not.toBeInTheDocument()
  })

  it('does not show a note when the word has none', async () => {
    setData([A1('dog-n', 'dog')], { '3000-dog-n': th('หมา') })
    renderReview()
    await ready()
    expect(screen.queryByText(/^\(/)).not.toBeInTheDocument()
  })

  it('shows the sense of a word, apart from the note, and both when there are two', async () => {
    setData([A1('abandon-v', 'abandon', { sense: 'ONE MEANING' })], {
      '3000-abandon-v': th('ล้มเลิก'),
    })
    const first = renderReview()
    await ready()
    expect(screen.getByText('(ONE MEANING)')).toBeInTheDocument()
    first.unmount()

    setData([A1('abandon-v', 'abandon', { note: 'animal', sense: 'ONE MEANING' })], {
      '3000-abandon-v': th('ล้มเลิก'),
    })
    renderReview()
    await ready()
    expect(screen.getByText('(animal · ONE MEANING)')).toBeInTheDocument()
  })

  it('th-en: shows the Thai meaning (lang="th"), part of speech and level, and hides the English word', async () => {
    await settingsRepo.update({ directions: ['th-en'] })
    renderReview()
    await ready()
    const thai = screen.getByText('แมว')
    expect(thai).toHaveAttribute('lang', 'th')
    expect(screen.getByText('noun')).toBeInTheDocument()
    expect(screen.getByLabelText('Level A1')).toBeInTheDocument()
    expect(screen.queryByText('cat')).not.toBeInTheDocument()
  })

  it('th-en: the English word (and the note) appear on the back', async () => {
    await settingsRepo.update({ directions: ['th-en'] })
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    expect(shownWord()).toBe('cat')
    expect(screen.getByText('(animal)')).toBeInTheDocument()
  })

  it('shows several parts of speech joined', async () => {
    setData([A1('left-adj', 'left', { pos: ['adjective', 'adverb'] })], {
      '3000-left-adj': th('ซ้าย'),
    })
    renderReview()
    await ready()
    expect(screen.getByText('adjective · adverb')).toBeInTheDocument()
  })

  it('shows the interval each rating would give, and the buttons start disabled', async () => {
    renderReview()
    await ready()
    expect(ratingButton('Again')).toBeDisabled()
    expect(ratingButton('Good')).toBeDisabled()
    expect(ratingButton('Again')).toHaveTextContent('1m')
    expect(ratingButton('Hard')).toHaveTextContent('6m')
    expect(ratingButton('Good')).toHaveTextContent('10m')
    // Fuzz is on in the app, so the Easy interval is about 8 days, not exactly 8.
    expect(ratingButton('Easy')).toHaveTextContent(/\dd/)
  })
})

describe('revealing the answer', () => {
  async function expectRevealed() {
    expect(await screen.findByText('แมว')).toHaveAttribute('lang', 'th')
    expect(screen.getByText('แมวนอนทั้งวัน')).toHaveAttribute('lang', 'th')
    expect(ratingButton('Good')).toBeEnabled()
    expect(screen.queryByRole('button', { name: /^Show answer/ })).not.toBeInTheDocument()
  }

  it('with the Show answer button', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    await expectRevealed()
  })

  it('by tapping the card', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(screen.getByText('cat'))
    await expectRevealed()
  })

  it('with Space', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ')
    await expectRevealed()
    expect(await cardRepo.getAllCards()).toHaveLength(0) // revealing saves nothing
  })

  it('with Enter', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard('{Enter}')
    await expectRevealed()
  })

  it('highlights the headword, or its inflection, in the English example', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    const mark = await screen.findByText('cats')
    expect(mark.tagName).toBe('MARK')
    expect(mark.closest('p')).toHaveTextContent('The cats sleep all day.')
  })

  it('puts the answer in an aria-live region', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    const thai = await screen.findByText('แมว')
    expect(thai.closest('[aria-live="polite"]')).not.toBeNull()
  })

  it('numbers do nothing before the answer is shown', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard('3')
    expect(await stored()).toHaveLength(0)
    expect(screen.getByRole('button', { name: /^Show answer/ })).toBeInTheDocument()
  })
})

describe('verified badge', () => {
  it('is shown only when the translation is verified', async () => {
    setData([CAT], { [CAT.id]: { ...CAT_TH, verified: true } })
    const user = userEvent.setup()
    renderReview()
    await ready()
    expect(screen.queryByText('verified ✓')).not.toBeInTheDocument() // not before the answer
    await user.click(showAnswer())
    expect(await screen.findByText('verified ✓')).toBeInTheDocument()
  })

  it('is absent, with no "unverified" warning, when verified is false', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    await screen.findByText('แมว')
    expect(screen.queryByText(/verified/i)).not.toBeInTheDocument()
  })

  it('a word edit can mark the card verified', async () => {
    await wordEditRepo.put({ wordId: CAT.id, verified: true, updatedAt: 1 })
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    expect(await screen.findByText('verified ✓')).toBeInTheDocument()
  })

  it('a word edit changes the Thai shown', async () => {
    await wordEditRepo.put({ wordId: CAT.id, thai: 'เหมียว', updatedAt: 1 })
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    expect(await screen.findByText('เหมียว')).toBeInTheDocument()
  })
})

describe('speaker button', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(window, 'speechSynthesis')
  })

  it('is hidden when speech is unsupported', async () => {
    renderReview()
    await ready()
    expect(screen.queryByRole('button', { name: /Pronounce/ })).not.toBeInTheDocument()
  })

  it('reads the English word when supported, and does not reveal the card', async () => {
    const speak = vi.fn()
    Object.defineProperty(window, 'speechSynthesis', {
      value: { getVoices: () => [{ lang: 'en-US' }], speak, cancel: vi.fn() },
      configurable: true,
    })
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string
        lang = ''
        voice: unknown = null
        constructor(text: string) {
          this.text = text
        }
      },
    )
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Pronounce cat' }))
    expect(speak).toHaveBeenCalledOnce()
    expect((speak.mock.calls[0]?.[0] as { text: string }).text).toBe('cat')
    expect(screen.getByRole('button', { name: /^Show answer/ })).toBeInTheDocument()
  })
})

describe('rating', () => {
  it('writes exactly one card and one log, with the duration', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    await user.click(ratingButton('Good'))
    await waitFor(async () => {
      expect(await stored()).toHaveLength(1)
    })
    const [card] = await stored()
    const [log] = await logs()
    expect(await logs()).toHaveLength(1)
    expect(card).toMatchObject({ id: `${CAT.id}:en-th`, state: State.Learning, reps: 1 })
    expect(log).toMatchObject({ cardId: card?.id, rating: Rating.Good, state: State.New })
    expect(log?.durationMs).toBeGreaterThanOrEqual(0)
    expect(log?.durationMs).toBeLessThanOrEqual(60_000)
  })

  it('the keys 1-4 rate Again, Hard, Good, Easy', async () => {
    const entries = ['a', 'b', 'c', 'd'].map((x) => A1(`${x}-n`, `word${x}`))
    setData(entries, Object.fromEntries(entries.map((e) => [e.id, th('ก')])))
    const user = userEvent.setup()
    renderReview()
    await ready()
    const rated: string[] = []
    for (const key of ['1', '2', '3', '4']) {
      rated.push(shownWord())
      await user.keyboard(' ')
      await user.keyboard(key)
      await waitFor(async () => {
        expect(await logs()).toHaveLength(rated.length)
      })
      // Saved is not yet shown: a key pressed before the next card is on screen is ignored.
      await ready()
    }
    const byWord = new Map((await logs()).map((l) => [l.cardId, l.rating]))
    expect(rated.map((w) => byWord.get(`3000-${w.replace('word', '')}-n:en-th`))).toEqual([
      Rating.Again,
      Rating.Hard,
      Rating.Good,
      Rating.Easy,
    ])
  })

  it('Space rates Good once the answer is shown (Anki behaviour)', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ') // reveal
    await user.keyboard(' ') // Good
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    expect((await logs())[0]?.rating).toBe(Rating.Good)
  })

  it('Enter does not rate once the answer is shown', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard('{Enter}')
    await user.keyboard('{Enter}')
    expect(await logs()).toHaveLength(0)
  })

  it('a double press cannot answer twice', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ')
    await user.keyboard('{Enter}')
    await user.dblClick(ratingButton('Good'))
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    expect(await logs()).toHaveLength(1)
  })

  it('a press that lands after the save but before the re-render is ignored', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    const good = ratingButton('Good')
    const transaction = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>
    const spy = vi.spyOn(db, 'transaction').mockImplementationOnce(((...args: unknown[]) =>
      transaction(...args).then((result) => {
        // A few microtasks later: the answer has been handled, React has not re-rendered.
        let later = Promise.resolve()
        for (let i = 0; i < 5; i++) later = later.then()
        void later.then(() => {
          good.click()
        })
        return result
      })) as unknown as typeof db.transaction)
    await user.click(good)
    await ready() // the same card again, unrevealed
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(await logs()).toHaveLength(1)
    spy.mockRestore()
  })

  it('shows the next card after an answer, and the counts go down', async () => {
    const entries = ['a', 'b', 'c'].map((x) => A1(`${x}-n`, `word${x}`))
    setData(entries, Object.fromEntries(entries.map((e) => [e.id, th('ก')])))
    const user = userEvent.setup()
    renderReview()
    await ready()
    const first = shownWord()
    const counts = () =>
      ['New', 'Learning', 'Review'].map(
        (label) => screen.getByText(label).nextElementSibling?.textContent,
      )
    expect(counts()).toEqual(['3', '0', '0'])
    await user.keyboard(' ')
    await user.keyboard('4') // Easy: graduates, leaves the queue
    await waitFor(() => {
      expect(shownWord()).not.toBe(first)
    })
    expect(counts()).toEqual(['2', '0', '0'])
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33')
  })

  it('a failed save shows an alert and keeps the card', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.click(showAnswer())
    const spy = vi.spyOn(db.cards, 'put').mockRejectedValueOnce(new Error('disk full'))
    await user.click(ratingButton('Good'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save that answer')
    expect(await stored()).toHaveLength(0)
    expect(await logs()).toHaveLength(0)
    expect(ratingButton('Good')).toBeEnabled()
    spy.mockRestore()
    await user.click(ratingButton('Good'))
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
  })
})

describe('interval labels', () => {
  const DAY = 86_400_000

  it.each(GRADES.map((grade) => [Rating[grade], grade] as const))(
    'the %s label equals the due date that gets stored (fuzz on)',
    async (name, grade) => {
      // A long-interval review card, so that fuzz has days of room to move in.
      await cardRepo.putCard({
        ...newStoredCard(CAT.id, 'en-th', Date.now()),
        state: State.Review,
        stability: 25,
        difficulty: 5,
        scheduled_days: 25,
        reps: 4,
        last_review: Date.now() - 25 * DAY,
      })
      const user = userEvent.setup()
      renderReview()
      await ready()
      await user.click(showAnswer())
      const label = ratingButton(name).querySelector('span:nth-child(2)')?.textContent
      await user.click(ratingButton(name))
      await waitFor(async () => {
        expect(await logs()).toHaveLength(1)
      })
      const [card] = await stored()
      const [log] = await logs()
      expect(log?.rating).toBe(grade)
      expect(formatInterval((card?.due ?? 0) - (log?.reviewedAt ?? 0), 'en')).toBe(label)
    },
  )
})

describe('undo', () => {
  async function answerShown(user: ReturnType<typeof userEvent.setup>, rating: string) {
    // The log is saved before the screen moves on: wait for the next question.
    await screen.findByRole('button', { name: /^Show answer/ })
    await user.keyboard(' ')
    await user.click(ratingButton(rating))
  }

  it('is disabled until something has been answered', async () => {
    renderReview()
    await ready()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

  it('deletes the card the answer created, and its log, and shows the card again, revealed', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await answerShown(user, 'Good')
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => {
      expect(await logs()).toHaveLength(0)
    })
    expect(await stored()).toHaveLength(0)
    expect(await screen.findByText('แมว')).toBeInTheDocument() // revealed
    expect(ratingButton('Good')).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

  it('restores the previous card state exactly when the card already existed', async () => {
    const first = rate(
      newStoredCard(CAT.id, 'en-th', Date.now() - 1000),
      Rating.Good,
      Date.now() - 1000,
      schedulerConfig({ desiredRetention: 0.9 }, false),
    )
    // Due now, in Learning.
    const before = { ...first.card, due: Date.now() - 1000 }
    await cardRepo.putCard(before)
    const user = userEvent.setup()
    renderReview()
    await ready()
    await answerShown(user, 'Hard')
    await waitFor(async () => {
      expect((await stored())[0]?.reps).toBe(before.reps + 1)
    })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => {
      expect(await logs()).toHaveLength(0)
    })
    expect(await stored()).toEqual([{ ...before, updatedAt: expect.any(Number) as number }])
  })

  it('Ctrl+Z and Cmd+Z undo too', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await answerShown(user, 'Good')
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    await user.keyboard('{Control>}z{/Control}')
    await waitFor(async () => {
      expect(await logs()).toHaveLength(0)
    })
    await screen.findByText('แมว') // the undone card is back, already revealed
    await user.click(ratingButton('Good'))
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    await user.keyboard('{Meta>}z{/Meta}')
    await waitFor(async () => {
      expect(await logs()).toHaveLength(0)
    })
  })

  it('is multi-level within the session: three answers, three undos', async () => {
    const entries = ['a', 'b', 'c'].map((x) => A1(`${x}-n`, `word${x}`))
    setData(entries, Object.fromEntries(entries.map((e) => [e.id, th(`ไทย-${e.word}`)])))
    const user = userEvent.setup()
    renderReview()
    await ready()
    const order: string[] = []
    for (let i = 1; i <= 3; i++) {
      order.push(shownWord())
      await answerShown(user, 'Good')
      await waitFor(async () => {
        expect(await logs()).toHaveLength(i)
      })
    }
    expect(await stored()).toHaveLength(3)
    // Undo in reverse: each time the card that was answered last comes back.
    for (let i = 3; i >= 1; i--) {
      await user.click(screen.getByRole('button', { name: 'Undo' }))
      await waitFor(async () => {
        expect(await logs()).toHaveLength(i - 1)
        expect(shownWord()).toBe(order[i - 1])
      })
      expect(await stored()).toHaveLength(i - 1)
    }
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

  it('has a visible label and a tooltip with the shortcut', async () => {
    renderReview()
    await ready()
    const button = screen.getByRole('button', { name: 'Undo' })
    expect(button).toHaveTextContent('Undo')
    expect(button).toHaveAttribute('title', 'Undo (Ctrl/Cmd+Z)')
  })

  it('moves focus to the done heading when the session is finished, not on arrival', async () => {
    const user = userEvent.setup()
    const first = renderReview()
    await ready()
    await answerShown(user, 'Easy')
    const done = await screen.findByRole('heading', { name: 'Session complete' })
    await waitFor(() => {
      expect(done).toHaveFocus()
    })

    // The same screen opened again, with nothing answered: focus is left alone.
    first.unmount()
    renderReview()
    const again = await screen.findByRole('heading', { name: 'Session complete' })
    expect(again).not.toHaveFocus()
    expect(document.body).toHaveFocus()
  })

  it('can undo from the done screen', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await answerShown(user, 'Easy')
    expect(await screen.findByText('Session complete')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('แมว')).toBeInTheDocument()
    expect(await logs()).toHaveLength(0)
  })
})

describe('queue rebuild and end screens', () => {
  it('a learning card due again shortly is shown at once when nothing else is due', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ')
    await user.click(ratingButton('Again')) // learning, due in 1 minute
    await ready() // no wait screen: the card is back, unrevealed
    expect(shownWord()).toBe('cat')
    expect(screen.getByText('Learning').nextElementSibling).toHaveTextContent('1')
    expect(screen.queryByText(/Next card in/)).not.toBeInTheDocument()
  })

  it('a learning card comes before new cards once it is due', async () => {
    const entries = ['a', 'b'].map((x) => A1(`${x}-n`, `word${x}`))
    setData(entries, Object.fromEntries(entries.map((e) => [e.id, th('ก')])))
    const first = rate(
      newStoredCard('3000-a-n', 'en-th', Date.now() - 600_000),
      Rating.Good,
      Date.now() - 600_000,
      schedulerConfig({ desiredRetention: 0.9 }, false),
    ).card // Learning, due ~now
    await cardRepo.putCard({ ...first, due: Date.now() - 1000 })
    renderReview()
    await ready()
    expect(shownWord()).toBe('worda') // the due learning card, not the new "wordb"
    expect(screen.getByText('Learning').nextElementSibling).toHaveTextContent('1')
  })

  describe('a learning card ahead of time', () => {
    const MIN = 60_000
    /** 09:00 local, so "5 hours ahead" is still the same study day in every timezone. */
    const NOW = new Date(2026, 2, 10, 9, 0).getTime()

    afterEach(() => {
      vi.useRealTimers()
    })

    /** "worda" is the only word, in Learning, due `aheadMs` from now. */
    async function pending(aheadMs: number, now = NOW) {
      vi.setSystemTime(now)
      setData([A1('a-n', 'worda')], { '3000-a-n': th('ก') })
      await cardRepo.putCard({
        ...newStoredCard('3000-a-n', 'en-th', now - MIN),
        state: State.Learning,
        stability: 2,
        difficulty: 5,
        reps: 1,
        learning_steps: 1,
        last_review: now - MIN,
        due: now + aheadMs,
      })
    }

    /** Only the clock is faked: nothing advances it by itself. */
    const freezeClock = () => vi.useFakeTimers({ toFake: ['Date'] })

    it.each([1, 19])('%i minutes ahead: shown immediately', async (minutes) => {
      freezeClock()
      await pending(minutes * MIN)
      renderReview()
      await ready()
      expect(shownWord()).toBe('worda')
      expect(screen.getByText('Learning').nextElementSibling).toHaveTextContent('1')
    })

    it.each([
      ['25 minutes', 25 * MIN, 'Next card in 25 min'],
      ['5 hours', 5 * 60 * MIN, 'Next card in 5 h'],
    ])('%s ahead: "next card in", not "done for today"', async (_name, ahead, title) => {
      freezeClock()
      await pending(ahead)
      renderReview()
      expect(await screen.findByText(title)).toBeInTheDocument()
      expect(screen.queryByText(/done for today/)).not.toBeInTheDocument()
      expect(screen.queryByText('Nothing to study today')).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/')
    })

    it('"Study now" shows the waiting card early', async () => {
      freezeClock()
      await pending(5 * 60 * MIN)
      const user = userEvent.setup()
      renderReview()
      await user.click(await screen.findByRole('button', { name: 'Study now' }))
      await ready()
      expect(shownWord()).toBe('worda')
      expect(screen.getByText('Learning').nextElementSibling).toHaveTextContent('1')
    })

    it('appears by itself once it is within 20 minutes', async () => {
      // Not setImmediate: the fake IndexedDB runs on it, and a fake one runs its
      // callbacks with no microtasks between, committing transactions too early.
      vi.useFakeTimers({
        shouldAdvanceTime: true,
        toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
      })
      await pending(25 * MIN)
      renderReview()
      expect(await screen.findByText('Next card in 25 min')).toBeInTheDocument()
      await vi.advanceTimersByTimeAsync(6 * MIN)
      await ready()
      expect(shownWord()).toBe('worda')
    })

    it('due after the next 04:00: nothing left for this study day', async () => {
      freezeClock()
      await pending(5 * 60 * MIN, new Date(2026, 2, 10, 1, 0).getTime()) // due 06:00
      renderReview()
      expect(await screen.findByText('Nothing to study today')).toBeInTheDocument()
      expect(screen.queryByText(/Next card in/)).not.toBeInTheDocument()
    })

    it('nothing pending: no wait screen', async () => {
      freezeClock()
      vi.setSystemTime(NOW)
      await settingsRepo.update({ newCardsPerDay: 0 })
      renderReview()
      expect(await screen.findByText('Nothing to study today')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Study now' })).not.toBeInTheDocument()
    })
  })

  const figure = (label: string) => screen.getByText(label).nextElementSibling

  it('done screen: today’s totals, this session, and "done for today"', async () => {
    const entries = ['a', 'b'].map((x) => A1(`${x}-n`, `word${x}`))
    setData(entries, Object.fromEntries(entries.map((e) => [e.id, th('ก')])))
    const user = userEvent.setup()
    renderReview()
    await ready()
    for (let i = 0; i < 2; i++) {
      await user.keyboard(' ')
      await user.keyboard('4')
      await waitFor(async () => {
        expect(await logs()).toHaveLength(i + 1)
      })
    }
    expect(await screen.findByText('Session complete')).toBeInTheDocument()
    expect(figure('Studied today')).toHaveTextContent('2 cards')
    expect(figure('Time studied today')).toHaveTextContent(/\d+ s|min/)
    expect(screen.getByText('This session: 2 cards')).toBeInTheDocument()
    expect(screen.getByText(/done for today/)).toHaveTextContent('04:00')
    expect(screen.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/')
  })

  it('done screen totals survive a reload (fresh mount over the same database)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      let now = new Date(2026, 2, 10, 9, 0).getTime()
      vi.setSystemTime(now)
      const entries = ['a', 'b'].map((x) => A1(`${x}-n`, `word${x}`))
      setData(entries, Object.fromEntries(entries.map((e) => [e.id, th('ก')])))
      const user = userEvent.setup()
      const first = renderReview()
      await ready()
      // worda or wordb after 7 s, the other after 5 s; both Easy.
      for (const [i, seconds] of [7, 5].entries()) {
        now += seconds * 1000
        vi.setSystemTime(now)
        await user.keyboard(' ')
        await user.keyboard('4')
        await waitFor(async () => {
          expect(await logs()).toHaveLength(i + 1)
        })
      }
      await screen.findByText('Session complete')
      expect(figure('Time studied today')).toHaveTextContent('12 s')

      first.unmount()
      renderReview()

      expect(await screen.findByText('Session complete')).toBeInTheDocument()
      expect(figure('Studied today')).toHaveTextContent('2 cards')
      expect(figure('Time studied today')).toHaveTextContent('12 s')
      expect(screen.getByText('This session: 0 cards')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a card that came round twice counts once in today’s totals', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ')
    await user.keyboard('1') // Again: the same card comes straight back
    await ready()
    await user.keyboard(' ')
    await user.keyboard('4')
    expect(await screen.findByText('Session complete')).toBeInTheDocument()
    expect(await logs()).toHaveLength(2)
    expect(figure('Studied today')).toHaveTextContent('1 card')
    expect(screen.getByText('This session: 1 card')).toBeInTheDocument()
  })

  it('done screen mentions words that are still awaiting translation', async () => {
    const entries = [A1('a-n', 'worda'), A1('b-n', 'wordb'), A1('c-n', 'wordc')]
    setData(entries, { '3000-a-n': th('ก') })
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ')
    await user.keyboard('4')
    expect(await screen.findByText('Session complete')).toBeInTheDocument()
    expect(screen.getByText('2 words awaiting translation')).toBeInTheDocument()
  })

  it('empty: nothing to study today (new-card limit is 0)', async () => {
    await settingsRepo.update({ newCardsPerDay: 0 })
    renderReview()
    expect(await screen.findByText('Nothing to study today')).toBeInTheDocument()
    expect(screen.queryByText('Session complete')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Home' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('empty: every word awaits translation', async () => {
    setData([A1('a-n', 'worda'), A1('b-n', 'wordb')], {})
    renderReview()
    expect(await screen.findByText('No translated words yet')).toBeInTheDocument()
    expect(screen.getByText('2 words awaiting translation')).toBeInTheDocument()
    // Nothing was ever there to answer, so there is no Undo at all.
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

describe('resuming', () => {
  it('starts from the saved state: today’s answers are already counted', async () => {
    const entries = ['a', 'b', 'c'].map((x) => A1(`${x}-n`, `word${x}`))
    setData(entries, Object.fromEntries(entries.map((e) => [e.id, th('ก')])))
    await settingsRepo.update({ newCardsPerDay: 2 })
    const user = userEvent.setup()
    const first = renderReview()
    await ready()
    await user.keyboard(' ')
    await user.keyboard('4')
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    first.unmount() // "reload" in the middle of the session
    renderReview()
    await ready()
    expect(screen.getByText('New').nextElementSibling).toHaveTextContent('1') // 2 allowed, 1 done
    expect(await stored()).toHaveLength(1)
  })
})

describe('other states', () => {
  it('an unknown deck shows "Deck not found"', async () => {
    renderReview('no-such-deck')
    expect(await screen.findByText('Deck not found')).toBeInTheDocument()
  })

  it('the leave button goes Home, and nothing is lost', async () => {
    const user = userEvent.setup()
    renderReview()
    await ready()
    await user.keyboard(' ')
    await user.keyboard('3')
    await waitFor(async () => {
      expect(await logs()).toHaveLength(1)
    })
    await user.click(screen.getByRole('link', { name: 'Leave session' }))
    expect(await screen.findByText('home page')).toBeInTheDocument()
    expect(await stored()).toHaveLength(1)
  })

  it('is fully in Thai when the UI language is Thai', async () => {
    await settingsRepo.update({ uiLanguage: 'th' })
    const user = userEvent.setup()
    renderReview()
    expect(await screen.findByRole('button', { name: /^ดูคำตอบ/ })).toBeInTheDocument()
    const undo = screen.getByRole('button', { name: 'ย้อนกลับ' })
    expect(undo).toHaveTextContent('ย้อนกลับ')
    expect(undo).toHaveAttribute('title', 'ย้อนกลับ (Ctrl/Cmd+Z)')
    expect(screen.getByText('คำนาม')).toBeInTheDocument()
    expect(screen.getByLabelText('ระดับ A1')).toBeInTheDocument()
    await user.keyboard(' ')
    for (const label of ['อีกครั้ง', 'ยาก', 'ดี', 'ง่าย']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${label}`) })).toBeEnabled()
    }
    expect(
      within(screen.getByRole('group', { name: 'จำได้แค่ไหน' })).getAllByRole('button'),
    ).toHaveLength(4)
    expect(screen.getByRole('button', { name: /^ดี/ })).toHaveTextContent('10 นาที')
  })
})
