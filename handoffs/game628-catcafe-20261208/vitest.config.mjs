import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
const engine=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({root:engine,resolve:{alias:engineAliases(engine)},test:{include:['handoffs/game628-catcafe-20261208/*.test.ts'],pool:'forks',minWorkers:1,maxWorkers:2}});
