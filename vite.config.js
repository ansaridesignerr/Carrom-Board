import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());

// Small file the app polls to learn that a new deployment exists. Never precached.
const versionFile = () => ({
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: BUILD_ID }) }); },
});

// Stringified into sw.js by Workbox, so it must not use anything from outside itself.
const networkFirstPage = async ({ request }) => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 6000);
  try {
    const res = await fetch(request, { cache: 'no-cache', signal: abort.signal });
    if (res.status < 500) return res;
    return (await caches.match('/index.html', { ignoreSearch: true })) || res;
  } catch {
    return (await caches.match('/index.html', { ignoreSearch: true })) || fetch(request);
  } finally {
    clearTimeout(timer);
  }
};

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [react(), versionFile(), VitePWA({
    registerType: 'prompt', // the new worker waits; src/pwa.js activates it outside a match
    injectRegister: false,
    includeManifestIcons: false,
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
      // Only built files are cached. Supabase requests are never matched.
      globPatterns: ['**/*.{js,css,html,png,webp,woff2}'],
      globIgnores: ['icons/**'], // install icons are not needed to run the game
      cleanupOutdatedCaches: true,
      // Pages come from the network; the precached index.html is only the fallback.
      // These two settings stop the precache from answering "/" first.
      navigateFallback: null,
      directoryIndex: 'no-directory-index',
      runtimeCaching: [{ urlPattern: ({ request }) => request.mode === 'navigate', handler: networkFirstPage }],
    },
  })],
});
