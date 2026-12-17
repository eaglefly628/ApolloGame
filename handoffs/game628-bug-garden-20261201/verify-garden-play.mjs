import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const BASE=process.env.BUG_URL??'http://127.0.0.1:19094/',WIDE=process.env.BUG_WIDE==='1',TREE=process.env.BUG_TREE==='1',FULL=process.env.BUG_FULL==='1';
const routes=JSON.parse(await readFile(new URL('./evidence/rules-data/approaches.json',import.meta.url),'utf8'));
const label=FULL?'full-bag':TREE?'tree-positive':WIDE?'wide':'normal',out=new URL('./evidence/play-'+label+'/',import.meta.url);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:WIDE?2140:1600,height:1040}});
await context.addInitScript(()=>{const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(options){super({...options,sinkId:{type:'none'}});const tap=this.createMediaStreamDestination();window.__qaAudio={stream:tap.stream};const connect=AudioNode.prototype.connect,context=this;AudioNode.prototype.connect=function(destination,...rest){if(this.context===context&&destination===context.destination)connect.call(this,tap);return connect.call(this,destination,...rest);};}};});
const page=await context.newPage(),errors=[],warnings=[],checks=[];let recording=false,passed=false,recordedSound=null,recordingStartedAt=null;
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
const read=()=>page.evaluate(()=>window.bugExperienceQA.read());
const photo=async name=>page.screenshot({path:new URL(name+'.png',out).pathname});
const wait=async(fn,arg,timeout=15000)=>page.waitForFunction(fn,arg,{timeout});
async function move(axis,target,stance='walk'){
 await page.evaluate(async({axis,target,stance})=>{
  const surface=document.querySelector('#bug-world-surface'),read=()=>window.bugExperienceQA.read(),frame=()=>new Promise(r=>requestAnimationFrame(r));
  const emit=(code,type)=>surface.dispatchEvent(new KeyboardEvent(type,{code,key:code.startsWith('Key')?code.slice(3).toLowerCase():code,bubbles:true,cancelable:true}));
  const modifier=stance==='sneak'?'KeyC':stance==='run'?'ShiftLeft':null;if(modifier)emit(modifier,'keydown');
  try{for(let attempt=0;attempt<5;attempt++){
   const delta=target-read().player[axis];if(Math.abs(delta)<.04)return;const sign=Math.sign(delta),code=axis==='x'?(sign>0?'ArrowRight':'ArrowLeft'):(sign>0?'ArrowDown':'ArrowUp');emit(code,'keydown');
   try{const until=performance.now()+20000;while(performance.now()<until){const v=read().player[axis];if(sign>0?v>=target-.012:v<=target+.012)break;await frame();}}finally{emit(code,'keyup');}
  }}finally{if(modifier)emit(modifier,'keyup');}
  if(Math.abs(target-read().player[axis])>.10)throw Error('Actual input could not reach '+axis+'='+target+'; '+JSON.stringify(read().player));
 },{axis,target,stance});
}
async function face(pose){await page.evaluate(async pose=>{const s=document.querySelector('#bug-world-surface'),emit=(code,type)=>s.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true})),code=Math.abs(pose.fx)>.5?(pose.fx>0?'ArrowRight':'ArrowLeft'):(pose.fz>0?'ArrowDown':'ArrowUp');emit('KeyC','keydown');const t=window.bugExperienceQA.read().tick;emit(code,'keydown');while(window.bugExperienceQA.read().tick===t)await new Promise(r=>requestAnimationFrame(r));emit(code,'keyup');emit('KeyC','keyup');},{fx:pose.fx,fz:pose.fz});}
async function mark(name){await page.evaluate(name=>window.__gMarks?.push({name,atMs:performance.now()-window.__gStart,view:window.bugExperienceQA.read()}),name);}
async function record(){await page.evaluate(()=>{
 window.__gStart=performance.now();window.__gMarks=[];const stream=document.querySelector('canvas').captureStream(30);for(const track of window.__qaAudio.stream.getAudioTracks())stream.addTrack(track);
 const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:5500000}),chunks=[];
 const done=new Promise(resolve=>recorder.onstop=async()=>{const bytes=new Uint8Array(await new Blob(chunks,{type:recorder.mimeType}).arrayBuffer());let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));resolve(btoa(str));});
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};window.__gRecord={recorder,done};recorder.start(250);
 const seen=new Set();function observe(){const v=window.bugExperienceQA.read(),tree=v.bugs.find(b=>b.species==='beetle');if(['alert','flee','hidden'].includes(tree.phase)&&!seen.has(tree.phase)){seen.add(tree.phase);window.__gMarks.push({name:'bark-'+tree.phase,atMs:performance.now()-window.__gStart,view:v});}if(window.__gRecord.recorder.state==='recording')requestAnimationFrame(observe);}requestAnimationFrame(observe);
 });recordingStartedAt=await page.evaluate(()=>window.__gStart);recording=true;await mark('discovery');}
async function stop(){if(!recording)return;const raw=await page.evaluate(async()=>{window.__gRecord.recorder.stop();return window.__gRecord.done;});await writeFile(new URL('continuous.webm',out),Buffer.from(raw,'base64'));recording=false;recordedSound=await page.evaluate(()=>window.bugExperienceQA.sound());await writeFile(new URL('input-marks.json',out),JSON.stringify({recordingStartedAt,recordedSound,method:'DOM KeyboardEvents through original input listeners; QA read-only; no pose/item/state writes',marks:await page.evaluate(()=>window.__gMarks)},null,2));}
async function approach(route){let last=route.polyline[0];for(const [i,p]of route.polyline.entries()){if(!i)continue;const stance=i<3?'run':'sneak';if(Math.abs(p.x-last.x)>.01)await move('x',p.x,stance);if(Math.abs(p.z-last.z)>.01)await move('z',p.z,stance);last=p;}await face(route.pose);}
try{
 await page.goto(BASE+'?qa=1'+(WIDE?'&wide=1':'')+(FULL?'&bag=full':''),{waitUntil:'domcontentloaded'});await page.locator('#profile-start').waitFor({timeout:60000});await page.locator('#profile-start').click();await wait(()=>window.bugExperienceQA?.inspect().stats.models>=2,undefined,60000);await page.waitForTimeout(1500);await page.locator('#bug-world-surface').focus();
 const route=routes.approaches.find(r=>r.speciesId===(TREE?'trunk-beetle':'flower-butterfly'));
 if(!TREE&&!FULL){await record();await photo('01-discovery');await page.waitForTimeout(1500);}
 await page.keyboard.press('q');await page.waitForTimeout(220);
 if(!TREE&&!FULL){await page.keyboard.press('j');await wait(()=>window.bugExperienceQA.read().swing.outcome==='empty');await mark('empty');checks.push('distant real-input swing misses');await wait(()=>window.bugExperienceQA.read().swing.tick===0);}
 await approach(route);await mark('at-plant');await photo('02-approach');
 if(!TREE)await wait(()=>{const b=window.bugExperienceQA.read().bugs.find(b=>b.species==='butterfly');return b.phase==='perch'&&b.progress<.72;},undefined,12000);
 await mark('window');await page.keyboard.press('j');await wait(()=>window.bugExperienceQA.read().swing.outcome==='caught');await mark('capture');
 await wait(()=>{const v=window.bugExperienceQA.read();return v.swing.tick>=45||v.swing.tick===0;});await photo('03-caught');await wait(()=>window.bugExperienceQA.read().swing.tick===0);
 if(FULL){
  assert.equal((await read()).delivery,'full');await photo('04-full-held');await page.evaluate(()=>window.bugExperienceQA.flush());await page.reload();await wait(()=>!!window.bugExperienceQA,undefined,60000);assert.equal((await read()).delivery,'full');checks.push('full actual life bag survives reload with insect held');
  await page.locator('#profile-button').click();await page.locator('#eat').click();await wait(()=>window.bugExperienceQA.read().bag.used===3);await page.locator('#bug-retry').click();await wait(()=>window.bugExperienceQA.read().delivery==='stored');checks.push('existing bread use frees capacity and same receipt retry stores once');
 }else{
  await wait(()=>window.bugExperienceQA.read().delivery==='stored');checks.push(TREE?'actual quiet route catches beetle on reachable fork':'actual flower route and perch window catch butterfly');
 }
 if(!TREE&&!FULL){
  await page.waitForTimeout(350);await move('x',route.polyline[2].x,'run');await move('z',routes.entranceTurnZ,'run');const tree=routes.approaches.find(r=>r.speciesId==='trunk-beetle');await move('x',tree.pose.x,'run');await move('z',tree.pose.z-.45,'walk');await wait(()=>window.bugExperienceQA.read().bugs.find(b=>b.species==='beetle').phase==='hidden');checks.push('ordinary approach distinctly alerts and loses beetle up actual fork');
  const elapsed=await page.evaluate(()=>performance.now()-window.__gStart);if(elapsed<25000)await page.waitForTimeout(25000-elapsed);await mark('end');await stop();const duration=await page.evaluate(()=>performance.now()-window.__gStart);assert(duration<31000,'Continuous sequence exceeded 30s');await photo('05-complete');
 }
 await page.evaluate(()=>window.bugExperienceQA.flush());await page.reload();await wait(()=>!!window.bugExperienceQA,undefined,60000);const final=await read(),item=TREE?'insect-treebug':'insect-butterfly';assert.equal(final.bag.items.find(i=>i.kind===item)?.count,1);checks.push('reload retains exactly one actual Inventory insect');await page.locator('#profile-button').click();await photo('06-real-bag');assert.deepEqual(errors,[]);passed=true;
}catch(error){errors.push(error.message);await photo('failed').catch(()=>{});throw error;}
finally{if(recording)await stop().catch(()=>{});const final=await read().catch(()=>null),inspect=await page.evaluate(()=>window.bugExperienceQA?.inspect()).catch(()=>null),sound=await page.evaluate(()=>window.bugExperienceQA?.sound()).catch(()=>null);await writeFile(new URL('report.json',out),JSON.stringify({passed,base:BASE,wide:WIDE,tree:TREE,full:FULL,checks,errors,warnings,final,inspect,sound,recordingStartedAt,recordedSound},null,2));await context.close();await browser.close();console.log(JSON.stringify({passed,checks,errors,warnings}));}
