import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  root: clientRoot,
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false,
  },
});
