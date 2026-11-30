import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
const root=fileURLToPath(new URL('.',import.meta.url));
const repo=resolve(root,'../..');
export default defineConfig({root,base:'./',publicDir:'public',resolve:{alias:engineAliases(resolve(root,'runtime'))},server:{host:'127.0.0.1',port:18854,strictPort:true,fs:{allow:[repo]}},build:{outDir:'dist',emptyOutDir:true}});
