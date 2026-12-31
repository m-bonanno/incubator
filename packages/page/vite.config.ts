import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Relative addresses, so that a page also opens from the disk.
  base: './',
  build: { rolldownOptions: { input: ['index.html', 'stopped.html'] } },
});
