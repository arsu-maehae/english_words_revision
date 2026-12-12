import '@testing-library/jest-dom/vitest'
// In-memory IndexedDB so Dexie works under Vitest. Must load before Dexie.
import 'fake-indexeddb/auto'
import { configure } from '@testing-library/react'

// jsdom has no layout, so it doesn't implement scrolling. (Some tests run in node, without a DOM.)
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView = () => undefined
}

// The suite runs many files at once, and CI machines are slower than a laptop:
// give the UI longer than the one-second default before calling it a failure.
configure({ asyncUtilTimeout: 5000 })
