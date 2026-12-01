import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
import {appearanceBuild} from './appearance-build.mjs';

const here = path => fileURLToPath(new URL(path,import.meta.url));
export default defineConfig(({mode}) => {
  const title=mode==='title';
  const editor=mode==='editor';
  return {
    root:here('./'), publicDir:false, resolve:{alias:engineAliases(here('../../'))},
    base:editor?'/appearance-preview/':'/',
    plugins:title?[]:[appearanceBuild(editor)],
    build:{
      assetsInlineLimit:0, outDir:title?'web':editor?'editor-web':'block-web', assetsDir:title?'fade-assets':editor?'avatar-ui-assets':'block-assets',
      rollupOptions:{input:here(title?'./index.html':editor?'./editor.html':'./prototype/index.html')},
    },
  };
});
