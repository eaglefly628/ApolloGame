import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {engineAliases} from '../../scripts/engine-aliases.mjs';
const root = fileURLToPath(new URL('./',import.meta.url));
const engine = process.env.TOWN_ENGINE_ROOT ?? readFileSync(new URL('./.local-engine-root',import.meta.url),'utf8').trim();
import {appearanceBuild} from './appearance-build.mjs';
import {locomotionBuild} from './locomotion-build.mjs';
const observer={
 name:'game628-crowd-frame-evidence',
 enforce:'pre',
 transform(code,id){
  if(!id.endsWith('/src/renderer/three-renderer.ts'))return;
  const anchor='    this.capturePhysicalLuts();';
  if(code.split(anchor).length!==2)throw Error('Crowd evidence renderer anchor changed');
  const importPath=fileURLToPath(new URL('./frame-proof.ts',import.meta.url));
  return "import {recordTownFrame} from "+JSON.stringify(importPath)+";\n"+
    code.replace(anchor,"    recordTownFrame(id=>this.models.instance(id),cam,this.scene,this.width,this.height);\n"+anchor);
 }
};
export default defineConfig({root,preview:{host:'127.0.0.1',port:22011,strictPort:true},build:{rollupOptions:{input:{title:fileURLToPath(new URL('./index.html',import.meta.url)),town:fileURLToPath(new URL('./play.html',import.meta.url))}}},plugins:[appearanceBuild(false),locomotionBuild(),observer],resolve:{alias:engineAliases(engine),dedupe:['three']},server:{host:'127.0.0.1',port:22010,strictPort:true,fs:{allow:[engine,root]}}});
