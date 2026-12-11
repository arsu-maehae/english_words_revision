/**
 * The source dictionary. Every UI string lives here under a dotted key.
 * `th.ts` must satisfy the same `Dictionary` type, so a key missing from the
 * Thai dictionary (or an extra one) is a compile error.
 *
 * Placeholders look like {name} and are filled in by `translate()`.
 */
export const en = {
  'app.name': 'Vocab SRS',

  'common.loading': 'Loading…',
  'common.retry': 'Try again',

  'nav.main': 'Main',
  'nav.home': 'Home',
  'nav.browse': 'Browse',
  'nav.stats': 'Stats',
  'nav.settings': 'Settings',

  'gate.errorTitle': 'Can’t save your progress here',
  'gate.errorBody':
    'Vocab SRS keeps your study progress in your browser’s own storage (IndexedDB), and it isn’t available right now. This can happen in some private-browsing modes.',
  'gate.errorHint': 'Try a regular (non-private) window, or another browser.',
  'gate.errorDetails': 'Details: {message}',

  'home.today': 'Today',
  'home.today.newLeft': 'New cards left',
  'home.today.reviewsDue': 'Reviews due',
  'home.today.studied': 'Studied today',
  'home.today.shared':
    'These limits are shared by all decks. The numbers on each deck show what it could give you today, so they don’t add up.',
  'home.decks': 'Decks',
  'home.customDecks': 'Your decks',
  'home.loadErrorTitle': 'Couldn’t load the word list',
  'home.stat.total': 'Total',
  'home.stat.new': 'New',
  'home.stat.learning': 'Learning',
  'home.stat.review': 'Review',
  'home.awaitingOne': '{count} word awaiting translation',
  'home.awaiting': '{count} words awaiting translation',
  'home.loadTranslationsErrorTitle': 'Couldn’t load the translations',
  'home.study': 'Study',
  'home.studyDeck': 'Study {deck}',

  'notFound.title': 'Page not found',
  'notFound.back': 'Back to Home',

  'placeholder.comingSoon': 'Coming in Phase {phase}. This page is a placeholder.',
  'review.title': 'Review',
  'review.deck': 'Deck:',
  'browse.title': 'Browse',
  'stats.title': 'Stats',
  'settings.title': 'Settings',
} as const

/** Every key of the dictionary. */
export type TranslationKey = keyof typeof en

/** The shape every language must provide: all keys, string values. */
export type Dictionary = Record<TranslationKey, string>
