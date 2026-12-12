import { Route, Routes } from 'react-router-dom'
import DatabaseGate from './components/DatabaseGate.tsx'
import Layout from './components/Layout.tsx'
import NotFoundPage from './components/NotFoundPage.tsx'
import RedundantEditCleanup from './components/RedundantEditCleanup.tsx'
import ThemeSync from './components/ThemeSync.tsx'
import HomePage from './features/decks/HomePage.tsx'
import BrowsePage from './features/browse/BrowsePage.tsx'
import ReviewPage from './features/review/ReviewPage.tsx'
import SettingsPage from './features/settings/SettingsPage.tsx'
import StatsPage from './features/stats/StatsPage.tsx'

/** Routes inside the app shell. The router itself is provided by main.tsx. */
export default function App() {
  return (
    <DatabaseGate>
      <RedundantEditCleanup />
      <ThemeSync />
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
