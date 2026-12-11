/** The part of a SpeechSynthesisVoice we look at (so tests need no browser). */
export interface VoiceLike {
  lang: string
  name?: string
}

/** True if the browser can speak (Web Speech API). */
export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

const isEnglish = (voice: VoiceLike) => /^en([-_]|$)/i.test(voice.lang)
const isUs = (voice: VoiceLike) => /^en[-_]us$/i.test(voice.lang)

/** Prefer an en-US voice, then any English voice. undefined if there is none. */
export function pickEnglishVoice<T extends VoiceLike>(voices: readonly T[]): T | undefined {
  return voices.find(isUs) ?? voices.find(isEnglish)
}

/**
 * Say `text` aloud in English. Stops anything already being said. Voices load
 * asynchronously in some browsers, so they are read at the moment of speaking;
 * with none loaded yet the browser's default voice is used for lang en-US.
 */
export function speakEnglish(text: string): void {
  if (!isSpeechSupported()) return
  const synth = window.speechSynthesis
  const utterance = new SpeechSynthesisUtterance(text)
  const voice = pickEnglishVoice(synth.getVoices())
  utterance.lang = voice?.lang ?? 'en-US'
  if (voice !== undefined) utterance.voice = voice
  synth.cancel()
  synth.speak(utterance)
}
