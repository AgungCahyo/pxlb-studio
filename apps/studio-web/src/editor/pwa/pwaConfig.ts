import type { VitePWAOptions } from 'vite-plugin-pwa'

export const STUDIO_PWA_OPTIONS: Partial<VitePWAOptions> = {
  registerType: 'autoUpdate',
  injectRegister: false,
  manifest: false,
  includeAssets: [
    'favicon.svg',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'pwa-maskable-512.png',
    'site.webmanifest',
  ],
  workbox: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest}'],
    globIgnores: ['**/locale-bundle-*.js', '**/locales-non-en-shared-*.js'],
    maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
    cleanupOutdatedCaches: true,
    skipWaiting: true,
    clientsClaim: true,
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/api\//, /^\/__/, /^\/_aistudio/],
    runtimeCaching: [
      {
        urlPattern: /\/assets\/(?:locale-bundle-|locales-non-en-shared-)[^/]+\.js$/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'studio-locale-bundles',
          expiration: {
            maxEntries: 20,
            maxAgeSeconds: 60 * 60 * 24 * 90,
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
      {
        urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'google-fonts-stylesheets',
          expiration: {
            maxEntries: 12,
            maxAgeSeconds: 60 * 60 * 24 * 365,
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
      {
        urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'google-fonts-webfonts',
          expiration: {
            maxEntries: 20,
            maxAgeSeconds: 60 * 60 * 24 * 365,
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
    ],
  },
  devOptions: {
    enabled: false,
  },
}
