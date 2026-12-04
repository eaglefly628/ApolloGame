import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {createReadStream,statSync} from 'node:fs';
import {basename,join} from 'node:path';
const base = fileURLToPath(new URL('../game628-unified-appearance-20261126/site/appearance-preview/art/face-studio-20261120/',import.meta.url));
const shared = fileURLToPath(new URL('../game628-unified-appearance-20261126/site/art/face-studio-20261120/',import.meta.url));
const clips = fileURLToPath(new URL('../game628-bus-rider-animation-20261201/public/art/',import.meta.url));
export default defineConfig({
  plugins:[{name:'body-arm-local-fixtures',configureServer(server){
    server.middlewares.use((req,res,next)=>{
      const path=req.url?.split('?')[0] ?? '';
      const file=basename(path);
      const folder=path.startsWith('/art/face-studio-20261120/')&&file==='shared-body.bin'?shared
        :path.startsWith('/art/face-studio-20261120/')&&/^(avatar-[0-9]{4}\.gltf|contact-handoff-[0-9]{2}\.(gltf|bin))$/.test(file)?base
        :path.startsWith('/clips/')&&/^(traveler|stand-to-sit-123430901|sit-to-stand-123390901)\.glb$/.test(file)?clips:null;
      if(!folder)return next();
      const input=join(folder,file);
      try {res.setHeader('Content-Length',statSync(input).size);} catch {return next();}
      res.setHeader('Content-Type',file.endsWith('.gltf')?'application/json':'application/octet-stream');
      createReadStream(input).pipe(res);
    });
  }}],
});
