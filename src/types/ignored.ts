/** A word the user doesn't want to study. Its cards and review logs are kept. */
export interface IgnoredWord {
  wordId: string
  /** Epoch ms. */
  ignoredAt: number
  /** Epoch ms of the last write, for sync. Set by the repository. */
  updatedAt?: number
}
