import type { MouseEvent } from 'react'
import { useT } from '../i18n/index.ts'
import { SpeakerIcon } from './icons.tsx'

interface SpeakerButtonProps {
  word: string
  onSpeak: (text: string) => void
}

/** Reads an English word aloud. Hide it when speech is unsupported. */
export default function SpeakerButton({ word, onSpeak }: SpeakerButtonProps) {
  const t = useT()
  return (
    <button
      type="button"
      aria-label={t('review.speak', { word })}
      onClick={(event: MouseEvent) => {
        event.stopPropagation() // don't also trigger whatever the button sits on
        onSpeak(word)
      }}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-indigo-600 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:hover:bg-slate-800"
    >
      <SpeakerIcon />
    </button>
  )
}
