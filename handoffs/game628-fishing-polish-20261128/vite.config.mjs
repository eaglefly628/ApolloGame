import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { engineAliases } from '../../scripts/engine-aliases.mjs';
const root = fileURLToPath(new URL('.', import.meta.url));
const repo = resolve(root, '../..');
const viewFile=fileURLToPath(new URL('./fishing-view.mjs',import.meta.url));
const fishingView={
  name:'game628-fishing-motion-preview',
  enforce:'pre',
  transform(source,id){
    if (id.endsWith('/src/renderer/three-renderer.ts')) {
      const anchor='    if (post) this.post.render(this.scene, cam, post, flashAmt);';
      if(source.split(anchor).length!==2) throw Error('Render anchor drift');
      return 'import { drawFishing } from '+JSON.stringify(viewFile)+';\n'+
        source.replace(anchor,'    drawFishing(this.scene,world,this.models.instance(\"player\"),cam);\n'+anchor);
    }
  }
};
export default defineConfig({ root, plugins:[fishingView], publicDir: 'public', resolve: { alias: engineAliases(repo) }, server: { host: '127.0.0.1', port: 20874, strictPort: true, fs: { allow: [repo] } }, build: { outDir: 'dist' } });
