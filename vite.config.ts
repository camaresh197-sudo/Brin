import { defineConfig } from 'vitest/config';
export default defineConfig({ base: './', build: { target: 'es2020', cssTarget: 'chrome80', chunkSizeWarningLimit: 1200, modulePreload: { polyfill: false } }, test: { include: ['tests/**/*.test.ts'] } });
