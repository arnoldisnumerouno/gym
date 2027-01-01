import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
const jsxFile = fileURLToPath(new URL('./src/jsx.js', import.meta.url));

export default defineConfig({
  base: '/gym/',
  resolve: { alias: { 'gym-jsx/jsx-runtime': jsxFile, 'gym-jsx/jsx-dev-runtime': jsxFile } },
  plugins: [
    react({ jsxImportSource: 'gym-jsx' }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Gym', short_name: 'Gym', description: 'Treninzi Ciklus 1',
        start_url: '/gym/', scope: '/gym/', display: 'standalone', orientation: 'portrait',
        background_color: '#121212', theme_color: '#121212',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } } },
        ],
      },
    }),
  ],
});
