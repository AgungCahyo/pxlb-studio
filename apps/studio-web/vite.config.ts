import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { STUDIO_PWA_OPTIONS } from './src/editor/pwa/pwaConfig'

export default defineConfig({
  plugins: [react(), VitePWA(STUDIO_PWA_OPTIONS)],
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    hmr: false,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-firebase',
              test: /[\\/]node_modules[\\/](firebase|@firebase)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 15,
            },
            {
              name: 'locale-bundle-nl',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]nl|extraNl|deltaNl|portalNl)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-fr',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]fr|extraFr|deltaFr|portalFr)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-de',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]de|extraDe|deltaDe|portalDe)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-id',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]id|extraId|deltaId|portalId)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-it',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]it|extraIt|deltaIt|portalIt)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-ja',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]ja|extraJa|deltaJa|portalJa)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-ko',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]ko|extraKo|deltaKo|portalKo)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-pl',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]pl|extraPl|deltaPl|portalPl)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-pt',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]pt|extraPt|deltaPt|portalPt)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-zh-Hans',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]zh-Hans|extraZhHans|deltaZhHans|portalZhHans)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-es',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]es|extraEs|deltaEs|portalEs)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-th',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]th|extraTh|deltaTh|portalTh)/,
              priority: 12,
            },
            {
              name: 'locale-bundle-zh-Hant',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](bundles[\\/]zh-Hant|extraZhHant|deltaZhHant|portalZhHant)/,
              priority: 12,
            },
            {
              name: 'locales-non-en-shared',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](volumetricCatalogs|lightingCatalogs|tilemapCatalogs|gridCatalogs|clipboardCatalogs|selectionPanelCatalogs|linkCelCatalogs|videoExportCatalogs)/,
              priority: 14,
            },
          ],
        },
      },
    },
  },
})
