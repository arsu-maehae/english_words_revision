// `npm run icons` draws every PNG and the .ico in public/ from public/icon.svg.
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// The icon's own background, so the icons that must be opaque have no white edge.
const background = '#4f39f6'

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    // Launchers crop maskable icons to a circle or squircle: keep a margin.
    maskable: { ...minimal2023Preset.maskable, padding: 0.1, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background } },
  },
  images: ['public/icon.svg'],
})
