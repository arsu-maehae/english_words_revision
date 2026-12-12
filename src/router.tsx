import { createHashRouter } from 'react-router-dom'
import App from './App.tsx'

/**
 * The app's router. Routes live after "#", so a static host such as GitHub
 * Pages serves every one of them without special rules. It is a data router, so
 * that pages can hold back a navigation (useBlocker).
 */
export function createAppRouter() {
  return createHashRouter([{ path: '*', element: <App /> }])
}
