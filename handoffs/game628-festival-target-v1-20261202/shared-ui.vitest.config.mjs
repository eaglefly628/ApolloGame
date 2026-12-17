import {defineConfig} from 'vitest/config';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({root,cacheDir:fileURLToPath(new URL('../../.cache/festival-target-shared-ui',import.meta.url)),resolve:{alias:engineAliases(root)},test:{include:['src/ui/components/**/*.test.ts'],environment:'happy-dom',pool:'forks',minWorkers:1,maxWorkers:1}});
