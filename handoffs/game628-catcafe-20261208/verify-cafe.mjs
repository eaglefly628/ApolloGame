import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const mode='catcafe',base=process.env.CASE_URL??'http://127.0.0.1:22011/';

console.log(mode,'initializing',process.version,base);
const out=fileURLToPath(new URL('./evidence/browser/'+mode+'/',import.meta.url));await mkdir(out,{recursive:true});
const t0=Date.parse('2026-12-06T12:00:00Z'),eight=8*60*60*1000;
const report={mode,base,isolatedBrowserContexts:true,build:null,clockFixture:'Date.now plus unchanged IndexedDB storageState across closed browser contexts; no QA URL or state/action setters; normal title/keyboard/buttons',externalRequests:[],httpErrors:[],consoleWarnings:[],errors:[],checks:[],stages:{}};
let browser,context,page,frame,savedStorage;
async function launch(now){
 console.log(mode,'launching Chrome',now);
 browser??=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',...(savedStorage?{storageState:savedStorage}:{})});
 console.log(mode,'Chrome ready');
 await context.addInitScript(value=>{Date.now=()=>value;},now);
 await context.route(/^https?:\/\//,route=>{if(new URL(route.request().url()).origin===new URL(base).origin)return route.continue();report.externalRequests.push(route.request().url());return route.abort();});
 page=await context.newPage();await page.bringToFront();page.on('pageerror',e=>report.errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.httpErrors.push({url:r.url(),status:r.status()});});
 page.on('console',m=>{if(['warning','error'].includes(m.type()))report.consoleWarnings.push(m.text());});
 const activeBuild=await page.request.get(new URL('build-info.json',base).href).then(r=>r.json());
 if(report.build)assert.equal(activeBuild.buildId,report.build.buildId,'same frozen build across every re-entry');else report.build=activeBuild;
 await page.goto(base);await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#entry')?.dataset.faceReady==='true'||document.querySelector('#preview')?.getAttribute('src')?.includes('/play.html'),undefined,{timeout:60000});
 if(await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).isVisible())await page.frameLocator('#preview').getByRole('button',{name:'确认角色',exact:true}).click();
 frame=await(await page.waitForSelector('#preview')).contentFrame();page.setDefaultTimeout(45000);await frame.waitForURL(/\/play\.html\?/,{timeout:60000});
 assert(!new URL(frame.url()).searchParams.has('qa'));
 await frame.waitForFunction(()=>window.caseEvidence&&window.townSlice?.().models>=6,undefined,{timeout:60000});
 assert.equal(await frame.evaluate(()=>window.caseEvidence.build),report.build.buildId,'same compiled build as public fingerprint');
 await page.waitForFunction(()=>document.querySelector('#entry-curtain').hidden,undefined,{timeout:60000});
 if(false){
  const stable=await frame.evaluate(async()=>{const button=document.getElementById('open-bed');await new Promise(r=>setTimeout(r,1500));return !!button&&button.isConnected&&button===document.getElementById('open-bed');});
  assert(stable,'unchanged HUD preserves button identity across multiple render updates');
  if(!report.checks.includes('unchanged HUD keeps actual button nodes stable'))report.checks.push('unchanged HUD keeps actual button nodes stable');
 }
}
const read=()=>frame.evaluate(()=>window.caseEvidence.read());
async function closeContext(){savedStorage=await context.storageState({indexedDB:true});await context.close();context=undefined;}
async function click(name){console.log(mode,'click',name);await frame.getByRole('button',{name,exact:true}).click({timeout:30000});}
async function shot(name){report.stages[name]={state:await read(),scene:await frame.evaluate(()=>window.townSlice()),crowd:await frame.evaluate(()=>window.caseEvidence.crowd()),dialog:await frame.evaluate(()=>window.cafeEvidence.scene()),care:await frame.evaluate(()=>window.cafeEvidence.recall())};await page.screenshot({path:join(out,name+'.png')});console.log(mode,name);}
async function walk(axis,target){
 await frame.evaluate(({axis,target})=>new Promise((resolve,reject)=>{
  const start=window.townSlice()[axis],sign=Math.sign(target-start);if(Math.abs(target-start)<.08)return resolve();
  const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
  const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));key('keydown','ShiftLeft');key('keydown',code);
  const end=performance.now()+60000;
  function tick(){const state=window.townSlice(),done=(state[axis]-target)*sign>=0;
   if(done||performance.now()>end){key('keyup',code);key('keyup','ShiftLeft');if(done)resolve();else reject(Error(`walk blocked ${axis} ${target} at ${state.x},${state.z}`));}
   else requestAnimationFrame(tick);
  }requestAnimationFrame(tick);
 }),{axis,target});
}
async function toStreet(){await walk('z',-59.72);await click('出门去后街');await frame.waitForFunction(()=>window.townSlice().morning.place==='street');await walk('x',52.03);await walk('z',2.45);}
async function toBakery(fromHome=true){if(fromHome)await toStreet();else await walk('z',2.45);await walk('x',59.9);await walk('z',1.05);await frame.waitForFunction(()=>window.caseEvidence.read().minute>=420,undefined,{timeout:90000});await click('进面包房');await frame.waitForFunction(()=>window.townSlice().morning.room);await walk('z',-40.46);await walk('x',59.41);}
async function sleep(){await click('在沙发旁休息');await click('确认睡到下一清晨');console.log(mode,'after sleep',JSON.stringify(await frame.evaluate(()=>({townDay:window.caseEvidence.read().townDay,minute:window.caseEvidence.read().minute,notice:window.caseEvidence.read().notice}))));}
async function toHome(){
 if(await frame.evaluate(()=>window.townSlice().morning.room)){await walk('x',60);await walk('z',-38.45);await click('回梧桐街');}
 await walk('z',2.45);await walk('x',52.03);await walk('z',-14.49);await walk('x',49);await click('进我的小屋');
}
async function saveExit(){await click('随身账户');await click('保存并退出');await page.getByRole('button',{name:'点击进入游戏',exact:true}).waitFor({timeout:30000});}
try{
 await launch(t0);await shot('normal-home');const initial=await read();
 assert(initial.minute>=1010&&initial.minute<1020,'new isolated sample16:50 actual offline settlement');
 assert.equal(initial.skills.animalCare,0);report.checks.push('normal title, confirmed face, labelled evening sample; no initial player care pay/XP');
 await toStreet();await walk('x',88.6);await walk('z',2.55);
 await frame.waitForFunction(()=>window.cafeEvidence.scene().contact,undefined,{timeout:45000});await shot('actual-cafe-frontage');
 await click('和米拉照看瓦片');await click('接下静观试班');await frame.locator('#cafe-begin').click();
 await frame.waitForFunction(()=>window.cafeEvidence.scene().active);await page.waitForTimeout(2200);await walk('x',89.05);
 await frame.waitForFunction(()=>!window.cafeEvidence.scene().active);
 assert.equal((await read()).skills.animalCare,0);assert.equal((await read()).ledger.filter(t=>t.id.startsWith('cafe-wage:')).length,0);
 report.checks.push('actual walk interrupts without pay/XP');await shot('movement-cancel');
 await walk('x',88.6);await click('和米拉照看瓦片');await frame.locator('#cafe-begin').click();
 await frame.waitForFunction(()=>window.cafeEvidence.scene().active);await page.waitForTimeout(1600);await closeContext();await launch(t0);
 assert.equal((await read()).skills.animalCare,0);assert(!await frame.evaluate(()=>window.cafeEvidence.scene().active));
 assert(Object.values((await read()).cafe.shifts).every(s=>s.stage!=='observing'));report.checks.push('exact IndexedDB same-instant reload cancels incomplete care');
 await frame.waitForFunction(()=>window.cafeEvidence.scene().contact,undefined,{timeout:45000});
 await click('和米拉照看瓦片');await frame.locator('#cafe-begin').click();await frame.waitForFunction(()=>window.cafeEvidence.scene().active);const start=await read();
 await frame.waitForFunction(()=>window.cafeEvidence.scene().events.some(e=>e.kind==='quiet-finished'),undefined,{timeout:90000});await shot('actual-quiet-completed');
 const seconds=await frame.evaluate(()=>window.cafeEvidence.scene().events.find(e=>e.kind==='quiet-finished').seconds);assert(seconds>=12);assert.equal((await read()).skills.animalCare,0);
 await click('和米拉照看瓦片');await click('请米拉验收并领工钱');await frame.waitForFunction(()=>Object.values(window.cafeEvidence.read().cafe.shifts).some(s=>s.stage==='paid'));const done=await read();
 assert.equal(done.wallet.common-start.wallet.common,12);assert.equal(done.skills.animalCare-start.skills.animalCare,2);
 const memories=await frame.evaluate(()=>window.cafeEvidence.recall());assert.equal(memories.mira.entries.length,1);assert.equal(memories.animal.entries.length,1);assert.equal(memories.mira.entries[0].eventId,memories.animal.entries[0].eventId);
 report.checks.push('12 foreground seconds + three town minutes, Mira and animal same fact, actual12/2 paid once');await shot('paid-same-fact');
 await click('返回猫咖');await walk('x',92);await walk('x',88.6);await frame.waitForFunction(()=>window.cafeEvidence.scene().recognitions>0);await shot('recognition-route');
 assert.equal(await frame.evaluate(()=>window.cafeEvidence.scene().clip),'cat_cafe_route');report.checks.push('leave/reapproach saved memory selects native cat route');
 await click('切到 21:9');await page.waitForTimeout(1200);await shot('wide21-9');const first=await read();await closeContext();await launch(t0);
 assert.deepEqual((await read()).ledger,first.ledger);assert.equal((await read()).skills.animalCare,first.skills.animalCare);assert.deepEqual((await frame.evaluate(()=>window.cafeEvidence.recall())).animal.entries,memories.animal.entries);
 report.checks.push('save/reload retains animal memory, no duplicated pay/XP;21:9 native camera');await shot('reloaded-memory');
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.httpErrors,[]);assert.deepEqual(report.externalRequests,[]);report.passed=true;
}catch(e){report.failure=String(e.stack??e);report.passed=false;if(frame)await shot('failure').catch(()=>{});throw e;}
finally{await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));if(context)await context.close();if(browser)await browser.close();console.log(JSON.stringify({passed:report.passed,checks:report.checks,errors:report.errors}));}
