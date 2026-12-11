import { isSpeechSupported, pickEnglishVoice, speakEnglish, type VoiceLike } from './speech.ts'

describe('pickEnglishVoice', () => {
  it('prefers en-US over other English voices', () => {
    const voices = [{ lang: 'en-GB' }, { lang: 'th-TH' }, { lang: 'en-US' }, { lang: 'en-AU' }]
    expect(pickEnglishVoice(voices)).toBe(voices[2])
  })

  it('falls back to any English voice', () => {
    const voices = [{ lang: 'th-TH' }, { lang: 'en-GB' }, { lang: 'en_AU' }]
    expect(pickEnglishVoice(voices)).toBe(voices[1])
    expect(pickEnglishVoice([{ lang: 'en' }])).toEqual({ lang: 'en' })
  })

  it('accepts underscores and any case (some Android voices use en_US)', () => {
    expect(pickEnglishVoice([{ lang: 'EN_us' }])).toEqual({ lang: 'EN_us' })
  })

  it('returns undefined when no voice is English, or there are none', () => {
    expect(pickEnglishVoice([{ lang: 'th-TH' }, { lang: 'fr-FR' }])).toBeUndefined()
    const none: VoiceLike[] = []
    expect(pickEnglishVoice(none)).toBeUndefined()
  })

  it('does not treat other languages that start with "en" as English', () => {
    expect(pickEnglishVoice([{ lang: 'eng-XX' }, { lang: 'enx' }])).toBeUndefined()
  })
})

describe('speech support', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(window, 'speechSynthesis')
  })

  function install(voices: { lang: string }[]) {
    const synth = { getVoices: () => voices, speak: vi.fn(), cancel: vi.fn() }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
    class Utterance {
      lang = ''
      voice: unknown = null
      text: string
      constructor(text: string) {
        this.text = text
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
    return synth
  }

  it('is unsupported in jsdom by default', () => {
    expect(isSpeechSupported()).toBe(false)
    expect(() => {
      speakEnglish('hello')
    }).not.toThrow()
  })

  it('speaks with the chosen voice, cancelling earlier speech first', () => {
    const us = { lang: 'en-US' }
    const synth = install([{ lang: 'en-GB' }, us])
    expect(isSpeechSupported()).toBe(true)
    speakEnglish('hello')
    expect(synth.cancel).toHaveBeenCalledOnce()
    expect(synth.speak).toHaveBeenCalledOnce()
    const utterance = synth.speak.mock.calls[0]?.[0] as {
      text: string
      lang: string
      voice: unknown
    }
    expect(utterance).toMatchObject({ text: 'hello', lang: 'en-US', voice: us })
  })

  it('still speaks (default voice, lang en-US) when no voices have loaded yet', () => {
    const synth = install([])
    speakEnglish('hello')
    const utterance = synth.speak.mock.calls[0]?.[0] as { lang: string; voice: unknown }
    expect(utterance.lang).toBe('en-US')
    expect(utterance.voice).toBeNull()
  })
})
