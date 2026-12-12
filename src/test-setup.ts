import '@testing-library/jest-dom/vitest'
// In-memory IndexedDB so Dexie works under Vitest. Must load before Dexie.
import 'fake-indexeddb/auto'

// jsdom has no layout, so it doesn't implement scrolling. (Some tests run in node, without a DOM.)
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView = () => undefined
}
