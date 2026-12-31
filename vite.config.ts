import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'], globIgnores: ['og-image.svg'], navigateFallbackDenylist: [/^\/(robots\.txt|sitemap\.xml|llms\.txt|push-pull-legs-program|rir-workout-tracker|offline-workout-log)(\/|$)/] },
      manifest: {
        name: 'Workout Forge',
        short_name: 'Workout Forge',
        description: 'Free workout planner and training log. Build 2-, 3- or 4-day programs in 4- to 12-week blocks, log sets offline and get your next targets. No account needed.',
        categories: ['fitness', 'health'],
        theme_color: '#16181b',
        background_color: '#16181b',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    // Tests opt in to CAPTCHA themselves; a site key in a local env file must not switch it on for the rest.
    env: { VITE_TURNSTILE_SITE_KEY: '' },
  },
})
