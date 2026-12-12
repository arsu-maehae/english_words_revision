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
  'review.leave': 'Leave session',
  'review.undo': 'Undo',
  'review.undoTooltip': 'Undo (Ctrl/Cmd+Z)',
  'review.progress': 'Session progress',
  'review.showAnswer': 'Show answer',
  'review.again': 'Again',
  'review.hard': 'Hard',
  'review.good': 'Good',
  'review.easy': 'Easy',
  'review.ratings': 'How well did you remember?',
  'review.speak': 'Pronounce {word}',
  'review.verified': 'verified ✓',
  'review.level': 'Level {level}',
  'review.saveError': 'Couldn’t save that answer. Please try again.',
  'review.deckNotFound': 'Deck not found',
  'review.backHome': 'Back to Home',
  'review.done.title': 'Session complete',
  'review.done.today': 'Studied today',
  'review.done.time': 'Time studied today',
  'review.done.session': 'This session: {cards}',
  'review.cardCountOne': '{count} card',
  'review.cardCount': '{count} cards',
  'review.done.finished': 'You’re done for today. New cards return at 04:00.',
  'review.wait.minutes': 'Next card in {count} min',
  'review.wait.hours': 'Next card in {count} h',
  'review.wait.body': 'A card you’re still learning comes round again later today.',
  'review.wait.studyNow': 'Study now',
  'review.empty.title': 'Nothing to study today',
  'review.empty.body':
    'Every card in this deck is scheduled for later, or today’s limit is used up. New and due cards return at 04:00.',
  'review.empty.untranslatedTitle': 'No translated words yet',
  'review.empty.untranslatedBody':
    'Words in this deck show up here as soon as their Thai translations are ready.',
  'pos.noun': 'noun',
  'pos.verb': 'verb',
  'pos.adjective': 'adjective',
  'pos.adverb': 'adverb',
  'pos.preposition': 'preposition',
  'pos.conjunction': 'conjunction',
  'pos.determiner': 'determiner',
  'pos.pronoun': 'pronoun',
  'pos.exclamation': 'exclamation',
  'pos.number': 'number',
  'pos.modal-verb': 'modal verb',
  'pos.auxiliary-verb': 'auxiliary verb',
  'pos.article': 'article',
  'pos.infinitive-marker': 'infinitive marker',
  'browse.title': 'Browse',
  'stats.title': 'Stats',
  'settings.title': 'Settings',
  'settings.translationNote': 'Thai translations are AI-assisted and are still being reviewed.',
  'review.title': 'Review',
} as const

/** Every key of the dictionary. */
export type TranslationKey = keyof typeof en

/** The shape every language must provide: all keys, string values. */
export type Dictionary = Record<TranslationKey, string>
