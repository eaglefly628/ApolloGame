import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { engineAliases } from '../../scripts/engine-aliases.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const work = fileURLToPath(new URL('../game628-weather-work/', import.meta.url));
export default defineConfig({
  root: work,
  publicDir: false,
  resolve: { alias: engineAliases(repo) },
  build: {
    assetsInlineLimit: 0,
    outDir: 'block-web',
    assetsDir: 'block-assets',
    rollupOptions: { input: fileURLToPath(new URL('../game628-weather-work/prototype/index.html', import.meta.url)) },
  },
});
