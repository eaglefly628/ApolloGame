import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({root,cacheDir:root+'.cache/festival-target-tests',resolve:{alias:engineAliases(root)},test:{include:['handoffs/game628-festival-target-v1-20261202/*.test.ts'],environment:'node',maxWorkers:1,minWorkers:1}});
