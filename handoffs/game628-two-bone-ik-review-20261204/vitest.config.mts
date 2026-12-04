import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { engineAliases } from '../../scripts/engine-aliases.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  root,
  resolve: { alias: engineAliases(root) },
  test: {
    include: ['handoffs/game628-two-bone-ik-review-20261204/*.probe.ts'],
    env: { ZEROCRAFT_STRICT: '1' },
  },
});
