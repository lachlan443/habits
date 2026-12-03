import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

// The app version shown in Settings comes from the root package.json, which
// `npm version` bumps on release. The Docker build copies it next to client/.
function appVersion() {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Service worker that precaches the built app shell (HTML, JS, CSS, icons,
    // manifest) so launches don't wait on the network. API calls are never
    // cached: there is no runtimeCaching, and /api is kept out of the
    // navigation fallback. New builds wait until UpdatePrompt applies them.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: false, // keep public/manifest.json as it is
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/metrics/],
        cleanupOutdatedCaches: true,
        inlineWorkboxRuntime: true
      },
      devOptions: { enabled: false }
    })
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion())
  },
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:7161'
    }
  }
});
