import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths so the build works on any static host / subfolder
  server: { open: true },
});
