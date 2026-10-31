import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development Vite runs *inside* the Express server (middleware mode, see server/src/dev-frontend.ts),
// so the app, API and WebSocket share one origin and port. This file is also used for `vite build`.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
});
