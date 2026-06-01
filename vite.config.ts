import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // VITE_BASE is set by the GitHub Actions deploy workflow for GitHub Pages.
  // Falls back to '/' for local dev and Netlify/Vercel deployments.
  base: process.env.VITE_BASE ?? '/',
});
