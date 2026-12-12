interface ProportionBarProps {
  total: number
  /** Drawn over one another from the start, so list the longest first. */
  parts: readonly { value: number; color: string }[]
}

/**
 * A horizontal bar showing how much of a total each part is. Decorative: the
 * numbers are always written next to it.
 */
export default function ProportionBar({ total, parts }: ProportionBarProps) {
  return (
    <svg width="100%" height="8" aria-hidden="true" className="block overflow-hidden rounded-full">
      <rect width="100%" height="8" fill="var(--chart-track)" />
      {parts.map(({ value, color }, i) => {
        // Anything above zero must be visible.
        const share = total > 0 && value > 0 ? Math.max(1, (value / total) * 100) : 0
        return (
          <rect key={i} width={`${String(share)}%`} height="8" rx="3" style={{ fill: color }} />
        )
      })}
    </svg>
  )
}
