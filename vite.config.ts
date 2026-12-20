/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version, description } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string; description: string }

/** Where GitHub Pages serves the app. */
const PAGES_BASE = '/english_words_revision/'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  // The built app lives under the repository's name; the dev server and the
  // tests at the root. VITE_BASE overrides it for hosting elsewhere.
  base: process.env.VITE_BASE ?? (command === 'build' || isPreview ? PAGES_BASE : '/'),
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits until the person accepts it (see UpdateBanner).
      registerType: 'prompt',
      injectRegister: false,
      // The glob below already lists the icons; don't list them twice.
      includeManifestIcons: false,
      manifest: {
        name: 'Vocab SRS',
        short_name: 'Vocab SRS',
        description,
        lang: 'en',
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#f8fafc',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Everything needed to study with no connection. Of the Thai font only
        // the woff2 files for Thai and Latin text: what browsers actually use.
        globPatterns: [
          '**/*.{js,css,html,ico,svg,png}',
          'assets/vocab-*.json',
          'assets/translations.th-*.json',
          // An optional local data pack, when one was built (docs/local-packs.md).
          'assets/pack-*.json',
          'assets/noto-sans-thai-{thai,latin}-{400,600}-normal-*.woff2',
        ],
        // Only people who sign in need the Supabase library, and signing in
        // needs a connection anyway.
        globIgnores: ['**/node_modules/**/*', 'assets/supabase-*.js'],
        // The translations file grows as batches are added.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Once a signed-in device has fetched it, keep it: the app then syncs
        // after starting offline without having to fetch it again.
        runtimeCaching: [
          {
            urlPattern: /\/assets\/supabase-[\w-]+\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'supabase-library', expiration: { maxEntries: 2 } },
          },
        ],
      },
    }),
  ],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    rolldownOptions: {
      output: {
        // The libraries change far less often than the app: in their own file,
        // an update doesn't make anyone download them again.
        codeSplitting: {
          groups: [
            // Loaded on demand (lib/sync/loadSync), and left out of the precache.
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            {
              name: 'vendor',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|dexie|dexie-react-hooks|ts-fsrs)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    testTimeout: 20_000,
    // Tests never reach a real project, whatever .env.local says.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
    alias: {
      'virtual:pwa-register/react': fileURLToPath(
        new URL('./src/test-pwa-register.ts', import.meta.url),
      ),
    },
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
}))
