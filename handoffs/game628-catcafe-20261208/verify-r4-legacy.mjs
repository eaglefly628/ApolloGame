import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.CASE_URL??'http://127.0.0.1:21998/';
const fixture=JSON.parse(await readFile(new URL('./fixtures/r4-legacy.json',import.meta.url)));
const origin=fixture.storage.origins[0],records=origin.indexedDB[0].stores[0].records;
const record=records.find(r=>r.key.endsWith(':wutong-morning-v01')),original=JSON.parse(record.value),before=original.data;
assert.equal(original.gameId,'game628-town-npc-runtime-v01');assert.equal(before.causal,undefined);
origin.origin=new URL(base).origin;
const female=process.argv[2]==='female';
origin.localStorage=[{name:'game628.appearance.v1',value:JSON.stringify({body:'0110',look:{starter:female?1:0,eyes:0,brows:0,nose:3,mouth:3,hair:female?32:0,hairColor:female?1:3,skin:0,iris:0,outfit:1,glasses:female?2:0,moustache:0,beard:0,...(female?{headShape:10}:{})}})}];
const out=new URL('./evidence/browser/legacy-'+(female?'female':'male')+'/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({viewport:{width:1440,height:900},storageState:fixture.storage});
await ctx.addInitScript(now=>{Date.now=()=>now;},before.hostTime);
const page=await ctx.newPage(),errors=[],httpErrors=[];await page.bringToFront();page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))httpErrors.push({url:r.url(),status:r.status()});});
const build=await page.request.get(new URL('build-info.json',base).href).then(r=>r.json());
const report={build:build.buildId,fixture:'R4 exact original envelope; only browser origin and saved appearance mapped',originalEnvelopeChecksum:original.checksum,checks:[],errors,httpErrors};
async function enter(){
 await page.goto(base);await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#entry')?.dataset.faceReady==='true',undefined,{timeout:90000});
 await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click();
 const f=await(await page.waitForSelector('#preview')).contentFrame();await f.waitForURL(/\/play\.html\?/);
 await f.waitForFunction(()=>window.caseEvidence&&window.townSlice?.().models>=6,undefined,{timeout:90000});
 await page.waitForFunction(()=>document.querySelector('#entry-curtain').hidden,undefined,{timeout:60000});
 assert.equal(await f.evaluate(()=>window.caseEvidence.build),build.buildId);return f;
}
try{
 let frame=await enter();
 for(let i=0;i<2;i++){
  const state=await frame.evaluate(()=>window.caseEvidence.read());
  for(const key of ['wallet','bank','bag','ledger','realStartDate','birthday'])assert.deepEqual(state[key],before[key],key);
  assert.deepEqual(state.events.slice(0,before.events.length),before.events,'exact prehistory and original events');
  for(const [id,receipt]of Object.entries(before.processed))assert.deepEqual(state.processed[id],receipt,'original receipt '+id);
  const shown=await frame.evaluate(()=>window.townSlice().modelKey);assert.match(shown,female?/\.v2\.0110\.1\./:/\.v2\.0110\.0\./);
  report.checks.push('pass '+(i+1)+': exact old wallet/bank/bag/ledger/history/receipts and saved '+(female?'female':'male')+' appearance');
  if(i===0){await frame.getByRole('button',{name:'随身账户',exact:true}).click();await frame.getByRole('button',{name:'保存并退出',exact:true}).click();await page.getByRole('button',{name:'点击进入游戏',exact:true}).waitFor();frame=await enter();}
  if(i===1&&female){await frame.getByRole('button',{name:'切到 21:9',exact:true}).click();await frame.waitForFunction(()=>{const f=window.townSlice().stage;return f.height>0&&Math.abs(f.width/f.height-21/9)<.02;});const stage=await frame.evaluate(()=>window.townSlice().stage);assert(stage.models.length<=6);report.checks.push('normal 21:9 aspect button preserves the original save and at most six presented people');report.wide=stage;}
 }
 await page.screenshot({path:new URL('restored.png',out).pathname});assert.deepEqual(errors,[]);assert.deepEqual(httpErrors,[]);report.passed=true;
}catch(error){report.passed=false;report.failure=String(error.stack??error);throw error;}
finally{await writeFile(new URL('report.json',out),JSON.stringify(report,null,2));await ctx.close();await browser.close();console.log(JSON.stringify(report));}
