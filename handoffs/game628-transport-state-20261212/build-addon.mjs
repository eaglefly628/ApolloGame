import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const here=fileURLToPath(new URL('./',import.meta.url));const root=resolve(here,'../..');
await build({entryPoints:[resolve(here,'source/transport.ts')],outfile:resolve(here,'transport.bundle.mjs'),bundle:true,format:'esm',target:'es2023',minify:false,alias:{'@engine':resolve(root,'src/engine'),'@skills':resolve(root,'src/skills'),'@atom-skills':resolve(root,'src/skills/atoms'),'@assets':resolve(root,'src/assets')},plugins:[{name:'core-only-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:resolve(here,'three-core.mjs')}));}}]});
