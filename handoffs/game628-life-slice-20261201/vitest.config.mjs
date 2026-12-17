import {defineConfig} from 'vitest/config';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({resolve:{alias:engineAliases(root)},test:{include:['handoffs/game628-life-slice-20261201/life-*.test.ts'],exclude:['**/evidence/**'],pool:'forks',minWorkers:1,maxWorkers:2}});
