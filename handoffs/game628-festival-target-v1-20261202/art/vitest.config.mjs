import{defineConfig}from'vitest/config';import{engineAliases}from'../../../scripts/engine-aliases.mjs';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));export default defineConfig({root,resolve:{alias:engineAliases(root)},test:{include:['handoffs/game628-festival-target-v1-20261202/art/art.test.ts'],pool:'forks',minWorkers:1,maxWorkers:1}});
