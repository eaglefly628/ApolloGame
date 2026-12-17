import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
const root=fileURLToPath(new URL('./',import.meta.url));
const engine=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({root,cacheDir:fileURLToPath(new URL('../../.cache/bug-garden-vite',import.meta.url)),resolve:{alias:engineAliases(engine)},server:{host:'127.0.0.1',port:19093,strictPort:true,fs:{allow:[engine,root]}},preview:{host:'127.0.0.1',port:19094,strictPort:true},build:{outDir:'dist'}});
