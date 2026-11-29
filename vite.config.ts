/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the app from /<repo>/; override with BASE=/ for other hosts.
const base = process.env.BASE ?? '/Mandarin-Learner/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: '龙门 Lóngmén: Chinese from zero to HSK 9',
        short_name: '龙门',
        description: 'An offline Mandarin course from complete beginner to advanced, with a Shanghainese track.',
        lang: 'en',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        background_color: '#f5efe3',
        theme_color: '#a8291f',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precached (works offline from the first visit): the app, every lexicon and sentence chunk (HSK 1–9, so a
        // lesson at any level opens), the character data, HSK 1–4 strokes, all font subsets and the Shanghainese
        // recording manifest. Only the strokes of HSK 5–9 characters (strokes/ext, ~5 MB) are runtime-cached;
        // Settings → "Download for offline" fetches them all. See PROGRESS.md, "Offline: what's cached".
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}', 'data/*.json', 'strokes/core/*.json', 'wu/phrases/manifest.json'],
        globIgnores: ['strokes/ext/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        // the licence and credit files are opened as pages, not the app
        navigateFallbackDenylist: [/\.txt$/],
        runtimeCaching: [
          {
            // stroke data of HSK 5–9 characters: ~1,800 files, filled on use or all at once by the Settings button
            urlPattern: /\/strokes\/ext\/.*\.json$/,
            handler: 'CacheFirst',
            // more than the number of ext characters (tools/ingest), so a full download never evicts itself
            options: { cacheName: 'strokes-ext', expiration: { maxEntries: 4000 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // licence and credit texts (Attributions links): cached when opened
            urlPattern: /\.txt$/i,
            handler: 'CacheFirst',
            options: { cacheName: 'notices', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // native-speaker Shanghainese recordings (none shipped yet): cached on first play
            urlPattern: /\/wu\/phrases\/.*\.(mp3|m4a|ogg|wav|webm)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'wu-audio', expiration: { maxEntries: 600 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 4000, // lexicon chunks are large by design and lazy-loaded
    rollupOptions: {
      output: {
        // keep data chunks recognisable so the service worker can treat them separately
        chunkFileNames: (chunk) =>
          chunk.facadeModuleId?.includes('/data/sentences/')
            ? 'assets/sent/[name]-[hash].js'
            : chunk.facadeModuleId?.includes('/data/lexicon/')
              ? 'assets/lex/[name]-[hash].js'
              : chunk.facadeModuleId?.includes('/data/content/') || chunk.facadeModuleId?.includes('/data/wu-')
                ? 'assets/content/[name]-[hash].js'
                : 'assets/[name]-[hash].js',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
