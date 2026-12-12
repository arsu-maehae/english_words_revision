// Stands in for `virtual:pwa-register/react` under Vitest (see vite.config.ts):
// there is no service worker to register, and so never a new version.
export function useRegisterSW() {
  return {
    needRefresh: [false, () => undefined] as const,
    offlineReady: [false, () => undefined] as const,
    updateServiceWorker: () => Promise.resolve(),
  }
}
