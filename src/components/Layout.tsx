import type { ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useT, type TranslationKey } from '../i18n/index.ts'
import { BrowseIcon, HomeIcon, SettingsIcon, StatsIcon } from './icons.tsx'
import PageBoundary from './PageBoundary.tsx'
import SyncStatusIcon from './SyncStatusIcon.tsx'
import UpdateBanner from './UpdateBanner.tsx'
import WriteErrorBanner from './WriteErrorBanner.tsx'

const NAV_ITEMS: { to: string; label: TranslationKey; icon: ReactNode; end?: boolean }[] = [
  { to: '/', label: 'nav.home', icon: <HomeIcon />, end: true },
  { to: '/browse', label: 'nav.browse', icon: <BrowseIcon /> },
  { to: '/stats', label: 'nav.stats', icon: <StatsIcon /> },
  { to: '/settings', label: 'nav.settings', icon: <SettingsIcon /> },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex flex-1 flex-col items-center gap-0.5 px-3 py-2 text-xs font-medium',
    'md:flex-none md:flex-row md:gap-2 md:rounded-md md:py-1.5 md:text-sm',
    isActive
      ? 'text-indigo-600 dark:text-indigo-400 md:bg-indigo-50 md:dark:bg-indigo-950'
      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
  ].join(' ')

/**
 * App frame: header with the app name, and one nav that is a bottom tab bar on
 * mobile and sits in the header from the `md` breakpoint up.
 */
export default function Layout() {
  const t = useT()
  // The review screen has its own fixed bottom bar, so the mobile tab bar steps aside.
  const { pathname } = useLocation()
  const inReview = pathname.startsWith('/review/')
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            {t('app.name')}
          </Link>
          <div className="flex items-center gap-2">
            <nav
              aria-label={t('nav.main')}
              className={[
                inReview ? 'max-md:hidden' : '',
                'fixed inset-x-0 bottom-0 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:static md:inset-auto md:border-0 md:bg-transparent md:p-0 dark:border-slate-800 dark:bg-slate-900',
              ].join(' ')}
            >
              {NAV_ITEMS.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
                  {item.icon}
                  {t(item.label)}
                </NavLink>
              ))}
            </nav>
            <SyncStatusIcon />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-24 md:pb-8">
        <UpdateBanner quiet={inReview} />
        <WriteErrorBanner />
        <PageBoundary key={pathname.split('/')[1]}>
          <Outlet />
        </PageBoundary>
      </main>
    </div>
  )
}
