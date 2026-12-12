import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from /<repo-name>/, so the deploy workflow
// sets BASE_PATH. Locally it falls back to the root.
export default defineConfig({
  plugins: [react()],
  base: process.env.BASE_PATH ?? '/',
});
