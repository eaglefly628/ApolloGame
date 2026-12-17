import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { engineAliases } from '../../scripts/engine-aliases.mjs';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root, publicDir: false, resolve: { alias: engineAliases(resolve(root, '../..')) },
  build: { outDir: 'session-dist', lib: { entry: resolve(root, 'session.ts'), formats: ['es'], fileName: () => 'fishing-session.js' } },
});
