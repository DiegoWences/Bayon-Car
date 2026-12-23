import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'BayonCar',
        short_name: 'BayonCar',
        description: 'Reservas, averías y documentos del Bayon',
        lang: 'es',
        display: 'standalone',
        start_url: '/',
        background_color: '#ffffff',
        theme_color: '#16323f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png}'],
        navigateFallbackDenylist: [/^\/api\//], // abrir un PDF no debe cargar la app
        // Los archivos ya vistos, y los importantes (src/lib/offline.ts), se abren sin conexión.
        runtimeCaching: [
          { urlPattern: /\/api\/files\/[\w-]+$/, handler: 'CacheFirst', options: { cacheName: 'papeles', cacheableResponse: { statuses: [200] } } },
        ],
      },
    }),
  ],
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  test: { include: ['tests/**/*.test.ts'], env: { TZ: 'Europe/Madrid' } },
})
