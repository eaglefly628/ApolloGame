import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {defineConfig} from 'vite';
import {appearanceBuild} from './appearance-build.mjs';

const engine = process.env.GAME628_ENGINE_CHECKOUT;
if (!engine) throw Error('Set GAME628_ENGINE_CHECKOUT to the 19074 engine worktree');
const {engineAliases}=await import(pathToFileURL(resolve(engine,'scripts/engine-aliases.mjs')).href);
const here = path => fileURLToPath(new URL(path,import.meta.url));
export default defineConfig({
  publicDir:false, resolve:{alias:engineAliases(engine)},
  plugins:[appearanceBuild(false)],
  build:{
    outDir:here('../evidence/probe-web'), emptyOutDir:false,
    lib:{entry:here('./probe-home.ts'),name:'Game628HomeAppearanceProbe',formats:['iife'],fileName:()=> 'p0-home.js'},
  },
});
