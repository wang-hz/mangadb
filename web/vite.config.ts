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
        id: '/',
        name: 'MangaDB',
        short_name: 'MangaDB',
        lang: 'zh-CN',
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
        // Precache only the app shell. Keep authenticated files and API responses
        // out of shared caches, including when opened as top-level navigations.
        navigateFallbackDenylist: [/^\/(?:api|health)(?:[/?]|$)/i],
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
