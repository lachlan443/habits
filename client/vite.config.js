import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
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
  plugins: [react(), tailwindcss()],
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
