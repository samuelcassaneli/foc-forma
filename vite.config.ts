import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const appBuild = new Date().toISOString();

// Arquitetura oficial: raiz '/' = Landing Page; '/app' = Aplicativo PWA.
// Assets estáticos ficam em '/' para atender tanto a Landing quanto o PWA sob '/app',
// enquanto o manifest PWA fixa id/scope/start_url em '/app'.
export default defineConfig({
  base: '/',
  define: { __APP_BUILD__: JSON.stringify(appBuild) },
  plugins: [
    { name: 'app-version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: appBuild }) }); } },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-512-maskable.png',
        'icons/apple-touch-icon.png',
      ],
      manifest: {
        id: '/app',
        name: 'FOC Forma — Treinos e Avaliação Física',
        short_name: 'FOC Forma',
        description:
          'Plataforma de personal trainer e aluno: treinos com animação de execução, check-in offline, avaliação física completa e evolução.',
        lang: 'pt-BR',
        theme_color: '#16181C',
        background_color: '#f7f8f7',
        display: 'standalone',
        orientation: 'portrait-primary',
        scope: '/app',
        start_url: '/app',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        navigateFallback: '/index.html',
        // Handlers de Web Push (push + notificationclick) vivem em public/push-sw.js
        importScripts: ['push-sw.js'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/exercise-media\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'supabase-exercise-media-cache',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
        ],
      },
    }),
  ],
});
