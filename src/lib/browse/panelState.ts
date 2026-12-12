/** History state of an entry that has the word panel on top of Browse. */
export const OPENED_PANEL = { openedPanel: true } as const

export const openedPanel = (state: unknown): boolean =>
  (state as Partial<typeof OPENED_PANEL> | null)?.openedPanel === true
