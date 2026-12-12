import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import App from './App.tsx'
import './index.css'
import { putBrowseUnderPanel } from './lib/browse/deepLink.ts'

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

// A data router, so that pages can hold back a navigation (useBlocker).
const router = createBrowserRouter([{ path: '*', element: <App /> }], {
  basename: import.meta.env.BASE_URL,
})

void putBrowseUnderPanel(router).finally(() => {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
})
