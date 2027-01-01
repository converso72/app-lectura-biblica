import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/app-lectura-biblica/' : '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Lectura Bíblica Anual',
        short_name: 'Biblia 365',
        description: 'Plan diario de lectura bíblica en 365 días (RVR1960 y NTV)',
        theme_color: '#FAF7F2',
        background_color: '#FAF7F2',
        display: 'standalone',
        orientation: 'any',
        start_url: process.env.GITHUB_PAGES ? '/app-lectura-biblica/' : '/',
        scope: process.env.GITHUB_PAGES ? '/app-lectura-biblica/' : '/',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/bolls\.life\/get-text\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'bible-chapters-cache',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 365
              }
            }
          }
        ]
      }
    })
  ]
});
