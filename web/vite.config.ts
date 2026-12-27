import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(process.env.VITE_APP_VERSION ?? 'dev'),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'MangaDB',
        short_name: 'MangaDB',
        description: '漫画数据库',
        theme_color: '#111827',
        background_color: '#111827',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/mangadb/reading-progress'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => /^\/api\/mangadb\/favorites(?:\/|$)/i.test(url.pathname)
              || (/^\/api\/mangadb\/(?:mangas|tags)\/?$/i.test(url.pathname)
                && (url.searchParams.has('favoriteOnly') || url.searchParams.has('favoriteFolderUuid'))),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^\/api\/file\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'manga-images',
              expiration: {
                maxEntries: 1000,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^\/api\/admin\/import\/uploads(?:\/.*)?$/i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^\/api\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              networkTimeoutSeconds: 10,
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    fs: { allow: ['.', '../shared'] },
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
