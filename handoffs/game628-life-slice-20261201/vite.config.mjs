import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
import {appearanceBuild} from '../game628-unified-appearance-20261126/appearance-build.mjs';

const here = path => fileURLToPath(new URL(path,import.meta.url));
export default defineConfig(({mode}) => {
  const title=mode==='title';
  return {
    root:here('./'), publicDir:false, resolve:{alias:engineAliases(here('../../'))},
    plugins:title?[]:[appearanceBuild(false)],
    build:{
      assetsInlineLimit:0, outDir:title?'web':'block-web', assetsDir:title?'fade-assets':'block-assets',
      rollupOptions:{input:here(title?'./index.html':'./prototype/index.html')},
    },
  };
});
