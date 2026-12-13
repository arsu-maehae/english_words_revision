import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import AccountSync from './components/AccountSync.tsx'
import DatabaseGate from './components/DatabaseGate.tsx'
import Layout from './components/Layout.tsx'
import NotFoundPage from './components/NotFoundPage.tsx'
import RedundantEditCleanup from './components/RedundantEditCleanup.tsx'
import ThemeSync from './components/ThemeSync.tsx'
import HomePage from './features/decks/HomePage.tsx'

// Home ships with the app shell. The other pages are fetched when first opened.
const BrowsePage = lazy(() => import('./features/browse/BrowsePage.tsx'))
const ReviewPage = lazy(() => import('./features/review/ReviewPage.tsx'))
const SettingsPage = lazy(() => import('./features/settings/SettingsPage.tsx'))
const StatsPage = lazy(() => import('./features/stats/StatsPage.tsx'))

/** Routes inside the app shell. The router itself is provided by main.tsx. */
export default function App() {
  return (
    <DatabaseGate>
      <RedundantEditCleanup />
      <ThemeSync />
      <AccountSync />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="review/:deckId" element={<ReviewPage />} />
          <Route path="browse" element={<BrowsePage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </DatabaseGate>
  )
}
