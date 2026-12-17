import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
const root=fileURLToPath(new URL('./',import.meta.url)),engine=fileURLToPath(new URL('../../',import.meta.url));
export default defineConfig({root,cacheDir:engine+'.cache/festival-target-v1',resolve:{alias:engineAliases(engine)},server:{host:'127.0.0.1',port:21965,strictPort:true,fs:{allow:[engine]}},preview:{host:'127.0.0.1',port:21966,strictPort:true},build:{outDir:'dist'}});
