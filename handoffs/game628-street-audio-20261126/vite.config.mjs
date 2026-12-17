import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';

const here = path => fileURLToPath(new URL(path,import.meta.url));
export default defineConfig(({mode}) => {
  if(mode==='ride')return {
    root:here('./'), publicDir:false, resolve:{alias:engineAliases(here('../../'))},
    build:{outDir:'ride-web', rollupOptions:{
      input:here('./ride-audio.ts'),
      output:{entryFileNames:'ride-audio.js',chunkFileNames:'[name]-[hash].js'},
    }},
  };
  const title=mode==='title';
  return {
    root:here('./'), publicDir:false, resolve:{alias:engineAliases(here('../../'))},
    build:{
      assetsInlineLimit:0, outDir:title?'web':'block-web', assetsDir:title?'fade-assets':'block-assets',
      rollupOptions:{input:here(title?'./index.html':'./prototype/index.html')},
    },
  };
});
