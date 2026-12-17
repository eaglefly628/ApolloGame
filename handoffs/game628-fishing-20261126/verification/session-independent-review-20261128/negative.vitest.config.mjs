import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { engineAliases } from '../../../../scripts/engine-aliases.mjs';
const repo=fileURLToPath(new URL('../../../../',import.meta.url));
export default defineConfig({root:repo,resolve:{alias:engineAliases(repo)},plugins:[{name:'independent-exit-dedupe-revert',enforce:'pre',transform(source,id){if(!id.endsWith('/handoffs/game628-fishing-20261126/session-core.ts'))return;const anchor='delivered = view.ledger.exits;';const hits=source.split(anchor).length-1;if(hits!==1)throw Error('Mutation anchor hits '+hits);console.error('[independent-mutation] delivered update anchor hits='+hits);return source.replace(anchor,'/* independent negative control: dedupe update removed */');}}],test:{include:['handoffs/game628-fishing-20261126/verification/session-core.test.ts','handoffs/game628-fishing-20261126/verification/session-independent-review-20261128/negative-core.replay.ts'],environment:'node'}});
