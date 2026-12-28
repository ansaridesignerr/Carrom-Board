import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'prompt', // src/pwa.js applies updates only outside a match
    injectRegister: false,
    includeAssets: ['favicon.png', 'apple-touch-icon.png'],
    manifest: {
      id: '/', name: 'Carrom Club', short_name: 'Carrom',
      description: 'Play online Carrom with your friends in private multiplayer rooms.',
      start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
      theme_color: '#0a86b5', background_color: '#0a86b5', categories: ['games', 'entertainment'],
      icons: [192, 512].flatMap((n) => [
        { src: `/icons/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' },
        { src: `/icons/maskable-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'maskable' },
      ]),
    },
    workbox: {
      // Only built files and fonts are cached. Supabase requests are never matched.
      globPatterns: ['**/*.{js,css,html,png,webp,woff2}'],
      navigateFallback: '/index.html',
      cleanupOutdatedCaches: true,
      runtimeCaching: [{ urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'fonts' } }],
    },
  })],
});
