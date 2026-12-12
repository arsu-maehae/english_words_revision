import { useState, type ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'

/**
 * For tests: like MemoryRouter, but a data router, which is what the app runs
 * on (useBlocker needs one). `children` is taken on the first render.
 */
export function TestRouter({
  initialEntries,
  children,
}: {
  initialEntries: string[]
  children: ReactNode
}) {
  const [router] = useState(() =>
    createMemoryRouter([{ path: '*', element: children }], { initialEntries }),
  )
  return <RouterProvider router={router} />
}
