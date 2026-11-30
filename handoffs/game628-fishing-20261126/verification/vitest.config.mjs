import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { engineAliases } from '../../../scripts/engine-aliases.mjs';
const repo = fileURLToPath(new URL('../../../', import.meta.url));
export default defineConfig({ root: repo, resolve: { alias: engineAliases(repo) }, test: { include: ['handoffs/game628-fishing-20261126/verification/*.test.ts'], environment: 'node' } });
