import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/travel-jot/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['images/*.webp', 'apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: '旅行随手记',
        short_name: '随手记',
        description: '把旅途里的照片、小视频、地点和想去的地方，都收在自己的手机里。',
        lang: 'zh-CN',
        start_url: '/travel-jot/',
        scope: '/travel-jot/',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#F6F8F3',
        theme_color: '#0D766E',
        categories: ['travel', 'lifestyle', 'photo'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        navigateFallback: '/travel-jot/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true
      }
    })
  ],
  build: {
    target: 'es2022'
  }
})
