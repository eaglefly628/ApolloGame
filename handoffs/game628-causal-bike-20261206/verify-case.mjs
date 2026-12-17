import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const mode=process.argv[2]??'no-relay',base=process.env.CASE_URL??'http://127.0.0.1:21998/';
assert(['no-relay','relay','manual','physical'].includes(mode),'known browser acceptance mode');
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
 if(await frame.evaluate(()=>window.townSlice().morning.place==='home')){
  const stable=await frame.evaluate(async()=>{const button=document.getElementById('open-bed');await new Promise(r=>setTimeout(r,1500));return !!button&&button.isConnected&&button===document.getElementById('open-bed');});
  assert(stable,'unchanged HUD preserves button identity across multiple render updates');
  if(!report.checks.includes('unchanged HUD keeps actual button nodes stable'))report.checks.push('unchanged HUD keeps actual button nodes stable');
 }
}
const read=()=>frame.evaluate(()=>window.caseEvidence.read());
async function closeContext(){savedStorage=await context.storageState({indexedDB:true});await context.close();context=undefined;}
async function click(name){console.log(mode,'click',name);await frame.getByRole('button',{name,exact:true}).click({timeout:30000});}
async function shot(name){report.stages[name]={state:await read(),scene:await frame.evaluate(()=>window.townSlice()),crowd:await frame.evaluate(()=>window.caseEvidence.crowd()),dialog:await frame.evaluate(()=>window.caseEvidence.dialog())};await page.screenshot({path:join(out,name+'.png')});console.log(mode,name);}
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
async function physicalRoute(){
 await toBakery();await frame.waitForFunction(()=>window.caseEvidence.read().causal.reserved&&window.caseEvidence.contacts().some(c=>c.owner==='resident-08'),undefined,{timeout:90000});
 await frame.locator('#case-talk-resident-08').click();await click('请启明取货时告知桂兰');await click('返回场景');await shot('morning-reservation');
 await walk('x',60);await walk('z',-38.45);await click('回梧桐街');await walk('z',2.45);await walk('x',114.8);await walk('z',3.32);
 await frame.waitForFunction(()=>window.caseEvidence.crowd().changes.some(e=>e.id==='resident-08'&&e.event==='bus-seat'),undefined,{timeout:180000});
 const boarding=await frame.evaluate(()=>window.caseEvidence.crowd());
 assert(boarding.changes.some(e=>e.id==='resident-08'&&e.event==='bus-board'));
 assert.equal((await read()).causal.delivered,false);assert.equal((await read()).fulfillment[2],undefined);
 assert((await read()).minute<=450);report.checks.push('07:05 reservation, real departure, east-stop boarding and driver seat before 07:30; no false breakfast delivery');await shot('first-duty-boarded');
 const before=await read();await saveExit();await closeContext();
 const handoffNow=t0+(715-before.minute)*60000;
 await launch(handoffNow);await walk('x',52.03);await walk('z',2.45);await walk('x',114.8);await walk('z',3.32);
 await frame.waitForFunction(()=>{const c=window.caseEvidence.crowd();return c.previousDriver==='resident-08'&&c.driver==='resident-09';},undefined,{timeout:90000});
 const handoff=await frame.evaluate(()=>window.caseEvidence.crowd());assert(handoff.changes.some(e=>e.id==='resident-08'&&e.event==='bus-exit'));assert(handoff.changes.some(e=>e.id==='resident-09'&&e.event==='bus-seat'));
 report.checks.push('12:02 east-stop changeover exits 08 through the door before 09 sits; one stable actor per resident');await shot('actual-duty-handoff');
 const afterHandoff=await read();await saveExit();await closeContext();
 const noonNow=handoffNow+(763-afterHandoff.minute)*60000;
 await launch(noonNow);await walk('x',52.03);await walk('z',2.45);await walk('x',73.85);await shot('noon-approach');
 await walk('x',99.3);
 await frame.waitForFunction(()=>window.caseEvidence.read().minute>=775,undefined,{timeout:90000});
 const atShop=await frame.evaluate(()=>window.caseEvidence.crowd()),zhou=atShop.leases.find(e=>e.id==='resident-08'),lumi=atShop.leases.find(e=>e.id==='resident-19');
 assert(zhou&&Math.hypot(zhou.point.x-99.3,zhou.point.z-1.7)<1.5);assert(lumi&&Math.hypot(lumi.point.x-101.9,lumi.point.z-1.55)<1.5);
 report.checks.push('12:55 diagnosis has both actual actors at repair/pickup positions');await shot('actual-noon-diagnosis');
 await frame.waitForFunction(()=>window.caseEvidence.read().minute>=788,undefined,{timeout:90000});
 await toBakery(false);await frame.waitForFunction(()=>window.caseEvidence.read().causal.delivered&&window.caseEvidence.crowd().leases.some(e=>e.id==='resident-08'&&e.point.area==='bakery'&&Math.hypot(e.point.x-58.05,e.point.z+40.9)<1),undefined,{timeout:90000});
 const atCounter=await frame.evaluate(()=>window.caseEvidence.crowd());assert(atCounter.changes.some(e=>e.id==='resident-08'&&e.event==='scene-door'&&e.reason.startsWith('entered')));
 assert((await read()).minute<810);assert.equal((await read()).ledger.filter(t=>t.id.startsWith('bike-wage:')).length,0);
 await frame.locator('#case-talk-resident-03').click();assert((await frame.locator('#case-answer-text').innerText()).includes('已经更正'));
 report.checks.push('real front-street walk and doorway enter before 13:30; actual relay corrects Guilan, NPC work earns no player wage');await shot('actual-noon-pickup');
}
try{
 await launch(t0);await shot('normal-home');
 await sleep();await frame.waitForFunction(()=>window.caseEvidence.read().townDay===2);
 if(mode==='physical'){await physicalRoute();report.passed=true;}
 else{
 if(mode==='relay'){
  await toBakery();await frame.waitForFunction(()=>window.caseEvidence.read().causal.reserved&&window.caseEvidence.contacts().some(c=>c.owner==='resident-08'),undefined,{timeout:90000});
  await frame.locator('#case-talk-resident-08').click();await click('请启明取货时告知桂兰');await click('返回场景');
  await toHome();
 }
 const before=await read();await saveExit();await closeContext();
 const resumedAt=t0+(mode==='manual'?(770-before.minute)*60000:eight);
 await launch(resumedAt);const returned=await read();
 assert.deepEqual(returned.wallet,before.wallet);assert.equal(returned.skills.bikeRepair,before.skills.bikeRepair);
 assert.equal(returned.ledger.filter(t=>t.id.startsWith('bike-wage:')).length,0);report.checks.push('offline NPC work gives no player pay/XP');
 await shot('offline-returned');
 if(mode==='manual'){
  if((await frame.evaluate(()=>window.townSlice().morning.place))==='home')await toStreet();else await walk('z',2.45);
  await walk('x',101.9);await frame.locator('#case-talk-resident-19').click();await click('接下自行车短班');
  await frame.waitForFunction(()=>window.caseEvidence.read().causal.bike.accepted);
  await frame.waitForFunction(()=>window.caseEvidence.read().minute>=775,undefined,{timeout:90000});
  for(const name of ['转动车轮，听异响','松开刹车，再检查','查看挡泥板接触处','把挡泥板向内调整','转动车轮，听异响']){await click(name);await frame.waitForFunction(()=>!window.caseEvidence.dialog().operation);}
  assert.equal((await read()).causal.bike.spinVerified,false);report.checks.push('wrong inward adjustment is actually rejected by re-spin');await shot('wrong-adjustment');
  for(const name of ['把挡泥板向外调整','把挡泥板向外调整','转动车轮，听异响','进行短程试车','归还自行车并结账']){await click(name);await frame.waitForFunction(()=>!window.caseEvidence.dialog().operation);}
  const done=await read();assert.equal(done.causal.bike.paid,true);assert.equal(done.wallet.common-before.wallet.common,30);assert.equal(done.skills.bikeRepair-before.skills.bikeRepair,6);assert.equal(done.ledger.filter(t=>t.id.startsWith('bike-wage:')).length,1);report.checks.push('actual short shift paid once into existing wallet and skill');await shot('manual-paid');
 }else{
  // At 14:50 Guilan has actually left her shop. Ask next opening morning.
  await sleep();await frame.waitForFunction(()=>window.caseEvidence.read().townDay===3);
  await toBakery();await frame.locator('#case-talk-resident-03').click();const answer=await frame.locator('#case-answer-text').innerText();
  assert(mode==='relay'?answer.includes('已经更正'):answer.includes('还没收到检查结果'));report.checks.push('Guilan answer follows actual received source: '+answer);await shot('guilan-answer');
  await frame.locator('#case-date').fill('2026-12-06');await click('查询这一天已知的内容');assert((await frame.locator('#case-answer-text').innerText()).includes('检查结果我还不清楚'));report.checks.push('actual earlier-date reservation is recalled without the later diagnosis');await shot('reservation-date');
  await frame.locator('#case-date').fill('2026-12-05');await click('查询这一天已知的内容');assert((await frame.locator('#case-answer-text').innerText()).includes('还不知道'));await shot('old-date');
 }
 const first=await read();await closeContext();await launch(resumedAt);assert.deepEqual((await read()).events,first.events);assert.deepEqual((await read()).ledger,first.ledger);assert.deepEqual((await read()).stock,first.stock);report.checks.push('same-instant re-entry repeats no facts/stock/payment');
 report.passed=true;
 }
 assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(report.httpErrors,[]);
}catch(e){report.failure=String(e?.stack??e);report.passed=false;if(frame)await shot('failure').catch(()=>{});throw e;}
finally{await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));if(context)await context.close();if(browser)await browser.close();console.log(JSON.stringify({mode,passed:report.passed,checks:report.checks,errors:report.errors}));}
