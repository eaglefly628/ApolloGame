// Cross-platform local candidate launcher. No deploy, install, or shared file writes.
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {spawnSync,spawn} from 'node:child_process';
const here=fileURLToPath(new URL('.',import.meta.url)),repo=resolve(here,'../..');
const entries={life:['game628-life-slice-20261201',19101],board:['game628-street-boardclub-20261201',19072],garden:['game628-bug-garden-20261201',19114],festival:['game628-festival-target-v1-20261202',21986]};
const key=process.argv[2],item=entries[key];
if(!item){console.error('Usage: node handoffs/game628-physics-life-pc-20261204/play.mjs life|board|garden|festival [--build-only]');process.exit(2);}
const [directory,port]=item,config=`handoffs/${directory}/vite.config.mjs`;
if(key==='garden'&&!readFileSync(resolve(repo,'src/services/save/indexeddb-save-port.ts'),'utf8').includes('strictRead?: boolean')){console.error('Garden requires the separately owned engine save dependency. Read ENGINE-DEPENDENCY.json and README before launching; refusing a weaker save reader.');process.exit(1);}
const assets=JSON.parse(readFileSync(resolve(here,'runtime-assets.json'),'utf8')).files;
for(const asset of assets.filter(a=>a.path.startsWith(`handoffs/${directory}/`)||(key==='board'&&a.path.startsWith('public/games/game628-boardclub/')))){
 const path=resolve(repo,asset.path);
 if(!existsSync(path)||createHash('sha256').update(readFileSync(path)).digest('hex')!==asset.sha256){console.error(`Missing/different runtime input: ${asset.path}. Restore the matching USB bundle first.`);process.exit(1);}
}
const vite=resolve(repo,'node_modules/vite/bin/vite.js');
const build=spawnSync(process.execPath,[vite,'build','--config',config],{cwd:repo,stdio:'inherit'});
if(build.status!==0)process.exit(build.status??1);
if(process.argv.includes('--build-only'))process.exit(0);
console.log(`G628-PHYSICS-LIFE-PC-20261204-r1 / ${key}: http://127.0.0.1:${port}/`);
const child=key==='life'
 ?spawn(process.platform==='win32'?'py':'python3',[`handoffs/${directory}/serve.py`],{cwd:repo,env:{...process.env,GAME628_SHOP_PORT:String(port)},stdio:'inherit'})
 :spawn(process.execPath,[vite,'preview','--config',config,'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:repo,stdio:'inherit'});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
