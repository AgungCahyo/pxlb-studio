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
              name: 'locales-extra',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/]extra/,
              priority: 12,
            },
            {
              name: 'locales-portal',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/]portal/,
              priority: 11,
            },
            {
              name: 'locales-delta',
              test: /[\\/]src[\\/]editor[\\/]locales[\\/](delta|tilemapCatalogs|volumetricCatalogs|lightingCatalogs)/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
