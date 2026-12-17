import {defineConfig} from 'vitest/config';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({root,cacheDir:fileURLToPath(new URL('../../.cache/bug-garden-vitest',import.meta.url)),resolve:{alias:engineAliases(root)},test:{include:['handoffs/game628-bug-garden-20261201/*.test.ts'],pool:'forks',minWorkers:1,maxWorkers:1}});
