import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin=process.argv[2]??'http://127.0.0.1:23489';
const variant=process.argv[3]??'A';
const port=new URL(origin).port;
const out=new URL('./evidence/'+port+'-'+variant+'/',import.meta.url);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const page=await browser.newPage({viewport:variant==='mobile'?{width:390,height:844}:{width:1440,height:810},deviceScaleFactor:1,reducedMotion:'reduce'});
page.setDefaultTimeout(60000);
const info=await (await fetch(origin+'/build-info.json')).json();
const r={build:info.buildId,fingerprint:info.fingerprint,variant,errors:[],frames:{},steps:{},assets:[]};
const photo=async name=>page.screenshot({path:new URL(name+'.png',out).pathname});
const button=(f,name)=>f.getByRole('button',{name,exact:true});
const pause=ms=>page.waitForTimeout(ms);
const current=async()=>await (await page.locator('#preview').elementHandle()).contentFrame();
const appearance=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('game628.appearance.v1')));
page.on('pageerror',e=>r.errors.push(String(e)));
page.on('console',msg=>{if(/THREE.WebGLProgram|GL_INVALID|Shader Error/i.test(msg.text()))r.errors.push(msg.text())});
page.on('response',res=>{if(/\/avatar-\d{4}\.gltf|portrait-v1\.bin|wax-face\/head-/.test(res.url())){
  try{r.assets.push({frame:new URL(res.frame().url()).pathname,url:res.url(),status:res.status()});}catch{}
}});
async function inside(place='home'){
 const frame=await current();
 await frame.waitForFunction(destination=>window.townSlice?.().morning.place===destination,place,{polling:150,timeout:65000});
 await page.locator('#entry-curtain').waitFor({state:'hidden'});
 await button(frame,place==='home'?'布置':'小镇手册').waitFor();
 return frame;
}
async function reality(frame){
 return frame.evaluate(()=>{
  const town=window.townSlice();const player=window.apolloPrototype.snapshot().player;
  return {slot:town.modelKey,live:player.Model3D.modelKey,animation:player.AnimState3D,
   place:town.morning.place,room:town.morning.room,x:town.x,z:town.z,camera:town.camera,
   wax:window.waxOn,rendered:town.stage.models.includes('player')};
 });
}
const same=(s,t)=>{assert.equal(s.slot,t.slot);assert.equal(t.slot,t.live);assert(t.rendered);};
try {
 await page.goto(origin);
 await button(page,'点击进入游戏').click();
 await page.locator('#entry[data-face-ready=true]').waitFor();
 const f=await current();
 const choose=async a=>{
  const option=f.locator('[data-action="'+a+'"]:visible');
  await option.click();
  // The existing controls apply queued inputs on the next simulation tick.
  await pause(180);
 };
 const draft=()=>f.evaluate(()=>Object.fromEntries(Object.entries(apolloPrototype.snapshot()).filter(([id])=>id.startsWith('draft-')).map(([id,v])=>[id.slice(6),Number(v.State.current)])));
 await choose('looks.tab.head');
 if(info.buildId.includes('F-AVATAR')){
  await f.waitForFunction(()=>[...document.querySelectorAll('#head-catalog button img')].filter(i=>i.complete&&i.naturalWidth).length===12);
  r.layout=await f.evaluate(()=>{
   const rect=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};
   const all=[...document.querySelectorAll('#head-catalog button, #appearance-tabs button,#workbench-buttons button')];
   const selected=document.querySelector('#head-catalog button[id$="-selected"]');
   const color=window.getComputedStyle(selected);
   return {elements:all.map(b=>({id:b.id,rect:rect(b),label:b.innerText})),
    selected:selected.id,color:color.color,bg:color.backgroundColor,
    stage:rect(document.getElementById('scene-stage')),controls:rect(document.getElementById('workbench-controls')),size:[innerWidth,innerHeight]};
  });
  const hit=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  assert.equal(hit(r.layout.stage,r.layout.controls),0);
  const {elements}=r.layout;
  for(const {id,rect} of elements) {
   const visible=rect[3]>0&&rect[1]<r.layout.size[1];
   if(visible){assert(rect[0]>=0&&rect[2]<=r.layout.size[0],id);assert(rect[3]-rect[1]>=44,id);}
  }
  assert.equal(new Set(elements.map(b=>b.id)).size,elements.length);
  assert.equal(r.layout.bg,'rgb(39, 98, 90)');
  const luminance=s=>s.match(/\d+/g).map(Number).map(v=>v/255).map(v=>v<.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  r.layout.contrast=(luminance(r.layout.color)+.05)/(luminance(r.layout.bg)+.05);
  assert(r.layout.contrast>=4.5);
 }
 if(variant==='mobile'){
  await photo('head');await choose('looks.headShape.8');
  assert.equal((await draft()).headShape,8);
  await button(f,'返回标题').click();await button(page,'点击进入游戏').waitFor();
  assert.equal(await appearance(),null);
 }else {
  if(variant==='B'){
   await choose('looks.headShape.2');
   await choose('looks.tab.body');
   await choose('looks.starter.0');
   await choose('avatar.build.2');
   await choose('looks.tab.hair');
   await choose('looks.hair.next');
   await choose('looks.hair.7');
   await choose('looks.hairColor.2');
   await choose('looks.tab.colors');
   await choose('looks.skin.3');
   await choose('looks.iris.2');
   await choose('looks.outfit.3');
   await choose('looks.tab.extras');
   await choose('looks.extras.glasses');
   await choose('looks.glasses.3');
   await choose('looks.tab.face');
   await choose('looks.face.eyes');
   await choose('looks.eyes.5');
   await choose('looks.face.mouth');
   await choose('looks.mouth.4');
   await choose('looks.tab.head');
   await choose('looks.headShape.2');
   assert.equal((await draft()).starter,0);
   assert.equal((await draft()).skin,3);
   assert.equal((await draft()).hair,7);
   assert.equal((await draft()).eyes,5);
   assert.equal((await draft()).glasses,3);
  }
  await pause(450);
  r.editorCamera=await f.evaluate(()=>apolloPrototype.snapshot().camera.Camera3D);
  await photo('editor');
  await button(f,'看近景').click();
  await pause(450);await photo('close');
  const want=r.draft=await draft();
  await button(f,'确认角色').click();
  let world=await inside();await pause(500);
  const hom=r.steps.home=await reality(world);
  const saved=r.stored=await appearance();
  assert.deepEqual(saved.look,want);
  const fields=['starter','eyes','brows','nose','mouth','hair','hairColor','skin','iris','outfit','glasses','moustache','beard','headShape'];
  const model='.v2.'+saved.body+'.'+fields.map(k=>saved.look[k].toString(36)).join('.');
  assert(hom.live.endsWith(model));same(hom,hom);
  if(variant==='B')assert.equal(saved.body[1],'2');
  await photo('home');
  async function hold(key,until) {
   await world.locator('#town-stage').focus();
   await page.keyboard.down(key);
   try{await until();}finally{await page.keyboard.up(key);}
  }
  async function at(name) {
   await world.waitForFunction(p=>window.townSlice()?.morning.place===p,name,{polling:125,timeout:30000});
  }
  if(variant!=='A-home'){
  await hold('s',()=>at('street'));
  await pause(650);const rear=r.steps.rear=await reality(world);same(hom,rear);
  await photo('rear');
  async function walkTo(axis,target,key){
   const sign=target>(await reality(world))[axis]?1:-1;
   try {
    await hold(key,()=>world.waitForFunction(({axis,target,sign})=>(townSlice()[axis]-target)*sign>=0,
      {axis,target,sign},{polling:80,timeout:30000}));
   }catch(error){r.blocked={axis,target,key,from:await reality(world)};throw error;}
  }
  const x1=(await reality(world)).x;
  let sideShot;
  await hold('d',async()=>{
   await world.waitForFunction(x=>townSlice().x>x+.9,x1,{polling:80,timeout:25000});
   r.steps.walk=await reality(world);same(hom,r.steps.walk);
   sideShot=photo('walk-side');
   await world.waitForFunction(()=>townSlice().x>=51.98,null,{polling:20,timeout:25000});
  });
  await sideShot;
  // Recenter if Chrome advanced several ticks while taking the walking screenshot.
  for(let n=0;n<4;n++){
   const x=(await reality(world)).x;
   if(x>=51.9&&x<=52.12)break;
   const key=x>52?'a':'d';
   await world.locator('#town-stage').focus();
   await page.keyboard.press(key,{delay:Math.min(230,Math.max(28,Math.abs(x-52)*220))});
  }
  r.steps.alleyEntry=await reality(world);
  await walkTo('z',1.15,'s');await pause(350);await photo('lane');
  r.steps.lane=await reality(world);
  await walkTo('x',59.8,'d');await walkTo('z',2.15,'s');await pause(350);await photo('front');
  r.steps.front=await reality(world);same(hom,r.steps.front);
  await walkTo('z',1.05,'w');
  await world.waitForFunction(()=>townSlice().clock>='07:00',null,{polling:200,timeout:30000});
  r.steps.backFacing=await reality(world);await photo('walk-back');
  for(let i=0;i<6;i++){
   await world.locator('#town-stage').focus();await page.keyboard.press('e');await pause(380);
   if(await world.evaluate(()=>townSlice().morning.room))break;
  }
  await world.waitForFunction(()=>townSlice().morning.room,null,{polling:150,timeout:12000});
  await pause(850);r.steps.bakery=await reality(world);same(hom,r.steps.bakery);await photo('bakery');
  }
  await button(world,'小镇手册').click();
  await button(world,'随身账户').click();
  await button(world,'保存并退出').click();
  const menuStart=page.getByRole('button',{name:/^(继续生活|点击进入游戏)$/});
  await menuStart.waitFor();
  assert.deepEqual(await appearance(),saved);
  await page.reload();
  await menuStart.click();
  const reopening=await Promise.race([
   page.locator('#entry[data-face-ready=true]').waitFor({timeout:100000}).then(()=>true),
   page.locator('#entry[data-screen=street]').waitFor({timeout:100000}).then(()=>false),
  ]);
  r.reopenedEditor=reopening;
  if(reopening){
   const restored=await current();
   await button(restored,'确认角色').waitFor();
   r.restoredDraft=await restored.evaluate(()=>Object.fromEntries(Object.entries(apolloPrototype.snapshot()).filter(([id])=>id.startsWith('draft-')).map(([id,v])=>[id.slice(6),Number(v.State.current)])));
   assert.deepEqual(r.restoredDraft,saved.look);
   await photo('reload-editor');
   await button(restored,'确认角色').click();
  }
  world=await inside(r.steps.bakery?.place??'home');
  r.steps.reload=await reality(world);same(hom,r.steps.reload);
  assert.deepEqual(await appearance(),saved);
  await photo('reload');
  if(info.buildId.includes('F-AVATAR'))for(const f of ['/appearance-preview/','/play.html']){
   assert(r.assets.some(a=>a.frame===f&&a.url.endsWith('portrait-v1.bin')&&a.status===200),f);
  }
 }
 assert.deepEqual(r.errors,[]);
 r.pass=true;
}catch(e){r.failure=String(e);console.error(e);await photo('failure').catch(()=>{});process.exitCode=1;}
finally{await writeFile(new URL('report.json',out),JSON.stringify(r,null,2)+'\n');await browser.close();}
