import {defineConfig} from 'vitest/config';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
export default defineConfig({
  root: repo,
  resolve: {alias: engineAliases(repo), dedupe: ['three']},
  test: {
    include: ['handoffs/game628-transport-state-20261212/evidence/independent/integration.test.ts'],
    pool: 'forks',
    maxWorkers: 1,
  },
});
