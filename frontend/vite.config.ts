/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // All that every visit loads stays in one file, though a lazy screen shares parts of it:
        // split, its stylesheets would come in another order, and other rules would win.
        codeSplitting: { groups: [{ name: 'app', tags: ['$initial'] }] },
      },
    },
  },
  server: {
    // The backend (backend/, port 8080) serves everything under /api. Proxying it
    // keeps the browser on one origin in dev: no CORS, and cookies just work (ADR 0010).
    // A key starting with ^ is a regex: /api and /api/..., but not e.g. /apiary.
    proxy: {
      '^/api(/|$)': 'http://localhost:8080',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.ts',
    // Stylesheets are empty in tests, but for a test that reads one as text (fonts.test.ts).
    css: { include: [/\.css\?raw$/] },
    // A fresh page per test file without a new worker for each: half the time of the default.
    // The files' memory adds up in a worker, so it is replaced when it has used this much.
    // Vitest's own limit is a share of all the machine's memory.
    pool: 'vmThreads',
    vmMemoryLimit: '500MB',
    // Only ends a test that is stuck: on a busy machine a good one can take over 5 s.
    testTimeout: 20_000,
  },
});
