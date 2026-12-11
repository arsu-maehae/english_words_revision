import { useCallback, useState } from 'react'
import { isSpeechSupported, speakEnglish } from './speech.ts'

/**
 * Speech for components. `supported` is false where the Web Speech API is
 * missing, so the speaker button can be hidden. Voices are looked up when
 * `speak` is called, which covers browsers that load them asynchronously.
 */
export function useSpeech(): { supported: boolean; speak: (text: string) => void } {
  const [supported] = useState(isSpeechSupported)
  const speak = useCallback((text: string) => {
    speakEnglish(text)
  }, [])
  return { supported, speak }
}
