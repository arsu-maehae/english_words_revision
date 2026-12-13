import type { SVGProps } from 'react'

/** Small decorative icons for the navigation. */
function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    />
  )
}

export const HomeIcon = () => (
  <Icon>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9.5h13V10" />
  </Icon>
)

export const BrowseIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Icon>
)

export const StatsIcon = () => (
  <Icon>
    <path d="M5 20V11" />
    <path d="M12 20V4" />
    <path d="M19 20v-6" />
  </Icon>
)

export const SettingsIcon = () => (
  <Icon>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="8" cy="17" r="2" />
  </Icon>
)

export const UndoIcon = () => (
  <Icon>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Icon>
)

export const SpeakerIcon = () => (
  <Icon>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
    <path d="M15.5 9a4 4 0 0 1 0 6" />
    <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12" />
    <path d="M18 6 6 18" />
  </Icon>
)

export const CheckIcon = () => (
  <Icon width="16" height="16">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
)

export const PencilIcon = () => (
  <Icon width="16" height="16">
    <path d="M4 20h4l11-11-4-4L4 16v4Z" />
    <path d="m13.5 6.5 4 4" />
  </Icon>
)

/** A crossed-out eye: hidden from study. */
export const EyeOffIcon = ({ size = 16 }: { size?: number }) => (
  <Icon width={size} height={size}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M4 4l16 16" />
  </Icon>
)

export const EyeIcon = ({ size = 16 }: { size?: number }) => (
  <Icon width={size} height={size}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.5" />
  </Icon>
)

export const MinusIcon = () => (
  <Icon width="20" height="20">
    <path d="M5 12h14" />
  </Icon>
)

export const PlusIcon = () => (
  <Icon width="20" height="20">
    <path d="M12 5v14M5 12h14" />
  </Icon>
)

export const ClockIcon = () => (
  <Icon width="16" height="16">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4.5l3 2" />
  </Icon>
)

const CLOUD = 'M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.5A3.75 3.75 0 0 1 17.25 18.5Z'

export const CloudIcon = () => (
  <Icon>
    <path d={CLOUD} />
    <path d="m9.5 13.5 2 2 3.5-3.5" />
  </Icon>
)

export const CloudSyncIcon = () => (
  <Icon>
    <path d={CLOUD} />
    <path d="M9 13h6l-2-2M15 15.5H9l2 2" />
  </Icon>
)

export const CloudOffIcon = () => (
  <Icon>
    <path d={CLOUD} />
    <path d="M4 4l16 16" />
  </Icon>
)

export const CloudAlertIcon = () => (
  <Icon>
    <path d={CLOUD} />
    <path d="M12 10.5v3M12 16h.01" />
  </Icon>
)
