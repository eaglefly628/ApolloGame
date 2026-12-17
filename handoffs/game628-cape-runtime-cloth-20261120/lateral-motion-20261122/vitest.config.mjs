import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {engineAliases} from '../../../scripts/engine-aliases.mjs';
const root=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig({root,resolve:{alias:engineAliases(resolve(root,'../../game628-cape-fit-preview-20261122/runtime'))},
test:{include:['lateral.replay.ts'],environment:'node',testTimeout:120000}});
