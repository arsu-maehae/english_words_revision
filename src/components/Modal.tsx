import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ModalProps {
  /** Id of the element that names the dialog. */
  labelledBy: string
  onClose: () => void
  /**
   * `dialog`: a box in the middle. `panel`: full screen on mobile, a side panel
   * on the right from the md breakpoint up.
   */
  variant?: 'dialog' | 'panel'
  children: ReactNode
}

const BOX = {
  dialog:
    'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl p-5 shadow-xl',
  panel: 'ml-auto h-full w-full overflow-y-auto p-5 shadow-xl md:max-w-md',
}

/**
 * A modal dialog. While it is open the rest of the page is inert, Escape or a
 * click on the backdrop closes it, and when it goes away focus returns to
 * whatever had it before (the row or button that opened it). Give one element
 * `data-autofocus` to focus it on opening; otherwise the dialog itself is.
 */
export default function Modal({ labelledBy, onClose, variant = 'dialog', children }: ModalProps) {
  const layer = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    const opener = document.activeElement
    const own = layer.current
    // Everything else in <body> is made unreachable, and restored afterwards.
    const behind = [...document.body.children].filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node !== own && !node.hasAttribute('inert'),
    )
    for (const node of behind) node.setAttribute('inert', '')
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current
    first?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      close.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      for (const node of behind) node.removeAttribute('inert')
      document.body.style.overflow = overflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return createPortal(
    <div
      ref={layer}
      className="fixed inset-0 z-50 flex bg-black/40"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={[
          'bg-white text-slate-900 outline-none dark:bg-slate-900 dark:text-slate-100',
          BOX[variant],
        ].join(' ')}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}
