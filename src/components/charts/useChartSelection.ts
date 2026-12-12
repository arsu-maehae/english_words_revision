import { useState } from 'react'

/**
 * Which part of a chart is being read. A tap, click or arrow key selects one and
 * it stays selected; a mouse passing over shows one only while it is there.
 * (A finger's "hover" ends the moment it lifts, so it must not count.)
 */
export function useChartSelection<T>() {
  const [selected, select] = useState<T>()
  const [hovered, setHovered] = useState<T>()
  return {
    active: hovered ?? selected,
    select,
    hover: (value: T, pointerType: string) => {
      if (pointerType === 'mouse') setHovered(value)
    },
    leave: () => {
      setHovered(undefined)
    },
  }
}
