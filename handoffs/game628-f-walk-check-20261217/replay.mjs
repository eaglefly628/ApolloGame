import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const [port='21665',tag='before',mode='measure']=process.argv.slice(2);
const base=new URL('http://127.0.0.1:'+port+'/');
const out=new URL('evidence/'+tag+'/',import.meta.url);
await mkdir(out,{recursive:true});
const info=await fetch(new URL('build-info.json',base)).then(r=>r.json());
const html=await fetch(new URL('play.html',base)).then(r=>r.text());
const bundle=html.match(/<script[^>]+src="([^"]*\/town-[^"]+\.js)"/)[1];
const report={build:info.buildId,fingerprint:info.fingerprint,mode,route:[],errors:[]};
const hz=Number(process.env.G628_HZ??60);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--disable-background-timer-throttling']});
const width=Number(process.env.G628_CAPTURE_WIDTH??1100);
const page=await browser.newPage({viewport:{width,height:Math.round(width*9/16)},deviceScaleFactor:1,reducedMotion:'reduce'});
page.on('pageerror',e=>{report.errors.push(e.message);console.log('pageerror',e.message);});
page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,170));});
await page.addInitScript(({enabled,hz})=>{
 const plainRAF=window.requestAnimationFrame.bind(window);
 if(hz===30){
  window.requestAnimationFrame=fn=>plainRAF(()=>plainRAF(fn));
 }
 const capture=window.jitterProof={rows:[],stills:[],phase:null,lastShot:0,shown:false,ticks:[],edges:[]};
 window.addEventListener('game628:tap-step',({detail})=>{if(capture.phase)capture.ticks.push({...detail,label:capture.phase,ms:performance.now()-capture.start})});
 const seen=new WeakMap();
 function soles(m){
  if(!seen.has(m)){
   seen.set(m,['Left','Right'].map(side=>{
    const mesh=m.getObjectByName(side+'-sole'),foot=m.getObjectByName(side+'Foot'),toe=m.getObjectByName(side+'ToeBase');
    if(!mesh||!foot||!toe)return null;
    mesh.updateMatrix();
    const axis=toe.position.clone().normalize(),a=mesh.geometry.attributes.position;
    const points=Array.from({length:a.count},(_,i)=>mesh.position.clone().fromBufferAttribute(a,i).applyMatrix4(mesh.matrix));
    const offsets=points.map(p=>p.dot(axis)),min=Math.min(...offsets),max=Math.max(...offsets);
    return {foot,heel:points.filter((_,i)=>offsets[i]<=min+.32*(max-min)),fore:points.filter((_,i)=>offsets[i]>=max-.32*(max-min))};
   }));
  }
  return seen.get(m).map(s=>s&&['heel','fore'].map(k=>Math.min(...s[k].map(p=>p.clone().applyMatrix4(s.foot.matrixWorld).y))));
 }
 capture.begin=()=>{capture.phase='stand';capture.start=performance.now();capture.rows=[];capture.stills=[];capture.ticks=[];capture.edges=[];capture.lastShot=0;};
 window.jitterCPU=(renderer,cam,world,draw)=>{
  const start=performance.now(),player=renderer.models.instance('player');
  const before=capture.phase&&enabled&&player?{root:player.position.toArray(),rotation:player.quaternion.toArray(),cam:cam.position.toArray()}:null;
  const result=draw();
  if(!player)return result;
  capture.shown=true;
  if(!capture.phase||!enabled)return result;
  const t=start-capture.start, canvas=renderer.gl.domElement, gl=renderer.gl.info.render;
  const r={t,drawMs:performance.now()-start,phase:capture.phase,root:before.root,yaw:before.rotation,cam:before.cam,
   sim:(()=>{const q=window.townSlice();return {x:q.x,z:q.z,speed:q.speed,motion:q.motion}})(),screen:player.position.clone().project(cam).toArray(),calls:gl.calls,triangles:gl.triangles,shoes:soles(player),
   step:player.userData.g628TapPose,
   world:(()=>{const p=world.getComponent('player','Transform');return [p.x,p.y]})(),
   actions:renderer.models.anims.get('player')?.mixer?._actions.filter(x=>x.isRunning()).map(x=>[x.getClip().name,x.time/x.getClip().duration,x.getEffectiveWeight()])};
  r.solePoints=seen.get(player).map(s=>s&&['heel','fore'].map(k=>{
 const points=s[k].map(p=>p.clone().applyMatrix4(s.foot.matrixWorld));
 return points.reduce((a,b)=>a.y<b.y?a:b).toArray();
}));
r.footMatrices=seen.get(player).map(s=>s?.foot.matrixWorld.toArray());
if(!capture.vertices) capture.vertices=seen.get(player).map(s=>['heel','fore'].map(k=>s[k].map(p=>p.toArray())));
  capture.rows.push(r);
  if(capture.wantVideo&&t-capture.lastShot>=28&&capture.stills.length<1300){
    capture.stills.push({t,phase:r.phase,image:canvas.toDataURL('image/jpeg',.82)});capture.lastShot=t;
  }
  return result;
 };
},{enabled:mode!=='plain',hz});
if(mode!=='plain'&&mode!=='room'){
 const root=new URL('../game628-bakery-art-match-20261213/dist/'+info.buildId+'/',import.meta.url);
 if(process.env.LOCAL)await page.route(base.href+'**',async route=>{
  let path=decodeURIComponent(new URL(route.request().url()).pathname.slice(1))||'index.html';
  await route.fulfill({path:new URL(path,root).pathname}).catch(()=>route.continue());
 });
 const draw='((post)=>post?this.post.render(this.scene,P,post,Ye):this.gl.render(this.scene,P))(Ue??(bloomOutside?bloomModes[bloomMode]:null))';
 await page.route('**'+bundle,async route=>{
  const response=await route.fetch(),js=await response.text();
  report.bundleSha256=createHash('sha256').update(js).digest('hex');
  assert.equal(js.split(draw).length,2);
   const body=js.replace(draw,'window.jitterCPU(this,P,e,()=>'+draw+')');
  report.instrumentedSha=createHash('sha256').update(body).digest('hex');
  await route.fulfill({response,body});
 });
}
let frame;
page.on('requestfailed',r=>console.log('failed',r.url(),r.failure()));
const button=(s,name)=>s.getByRole('button',{name,exact:true});
async function mark(label){
 const row=await frame.evaluate(()=>{const s=window.townSlice();return {x:s.x,z:s.z,place:s.morning.place,motion:s.motion,model:s.modelKey,camera:s.camera};});
 report.route.push({label,...row});console.log(tag,label,row.x,row.z);
}
async function walk(axis,target,fast=false){
 await frame.evaluate(()=>document.getElementById('town-stage')?.focus({preventScroll:true}));
 await frame.evaluate(({axis,target,fast})=>new Promise((resolve,reject)=>{
  const start=window.townSlice()[axis];
  if(Math.abs(start-target)<.025)return resolve();
  const sign=Math.sign(target-start);
  const code=axis==='x'?(sign>0?'KeyD':'KeyA'):(sign>0?'KeyS':'KeyW');
  const input=(type,k=code)=>window.dispatchEvent(new KeyboardEvent(type,{code:k,bubbles:true}));
  const release=()=>{input('keyup');if(fast)input('keyup','ShiftLeft');};
  let prev=start,last=0,progress=performance.now();
  if(fast)input('keydown','ShiftLeft');
  function tick(){
   const s=window.townSlice(),v=s[axis],now=performance.now();
   if((v-target)*sign>=-.005){release();resolve();return;}
   if(Math.abs(v-prev)>.001){prev=v;progress=now;}
   if(now-progress>45000){release();reject(Error('blocked '+code+' '+JSON.stringify([s.x,s.z,target])));return;}
   if(now-last>280){input('keydown');last=now;}
   requestAnimationFrame(tick);
  }tick();
 }),{axis,target,fast});
}
async function sequence(zone){
 const take=mode!=='plain';
 await frame.waitForTimeout(820);
 if(take)await frame.evaluate(v=>{window.jitterProof.begin();window.jitterProof.wantVideo=v;},mode==='video');

 const cdp=await page.context().newCDPSession(page);
 const surface=await frame.locator('.town-world-surface canvas').boundingBox();
 assert(surface);
 const x=Math.round(surface.x+surface.width*.58),y=Math.round(surface.y+surface.height*.73);
 const stage=async label=>frame.evaluate(label=>{
   const proof=window.jitterProof;
   proof.phase=label;
   const s=townSlice();proof.edges.push({label,ms:performance.now()-proof.start,x:s.x,z:s.z});
 },label);
 const touch=async (type,tx=x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:tx,y,id:1}]});
 if(process.env.G628_SOLO==='1'){
  await frame.locator('#town-stage').focus();
  await stage('stand');await page.waitForTimeout(400);
  await stage('key-short');
  await page.keyboard.down('d');await page.waitForTimeout(6);await page.keyboard.up('d');
  await page.waitForTimeout(1500);
 } else {
 await stage('stand');await page.waitForTimeout(400);
 await stage('mouse-click');for(let i=0;i<5;i++){await page.mouse.click(x,y);await page.waitForTimeout(90);}await page.waitForTimeout(500);
 await stage('touch-tap');for(let i=0;i<5;i++){await touch('touchStart');await touch('touchEnd');await page.waitForTimeout(90);}await page.waitForTimeout(500);
 const push=async(ms)=>{await touch('touchStart');await touch('touchMove',x-39);await page.waitForTimeout(ms);await touch('touchEnd');};
 await stage('touch-short');await push(32);await page.waitForTimeout(1500);
 await stage('touch-repeat');for(let i=0;i<10;i++){await push(45);await page.waitForTimeout(70);}await page.waitForTimeout(900);
 await stage('touch-hold');await push(800);await page.waitForTimeout(1200);
 await frame.evaluate(async()=>{
  document.getElementById('town-stage').focus();
  const proof=window.jitterProof;
  const stage=label=>{const {x,z}=townSlice();proof.phase=label;proof.edges.push({label,ms:performance.now()-proof.start,x,z});};
  const send=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const pulse=async(code,ms)=>{send('keydown',code);await wait(ms);send('keyup',code);};
  stage('key-short');await pulse('KeyD',6);await wait(1150);
  stage('key-repeat');for(let i=0;i<16;i++){await pulse('KeyD',50);await wait(65);}await wait(800);
  stage('key-hold');await pulse('KeyD',1150);await wait(800);
 });
 }
 await cdp.detach();
if(!take)return;
 const data=await frame.evaluate(()=>{const s=window.jitterProof;s.phase=null;return {rows:s.rows,stills:s.stills,ticks:s.ticks,edges:s.edges};});
 const range=Math.max(...data.rows.map(r=>r.root[0]))-Math.min(...data.rows.map(r=>r.root[0]));
 if(process.env.G628_SOLO!=='1')assert(range>1.0,zone+' did not move');
 report[zone]={rows:data.rows.length,range};
 await writeFile(new URL(zone+'.json',out),JSON.stringify(data.rows));
 await writeFile(new URL(zone+'-events.json',out),JSON.stringify({ticks:data.ticks,edges:data.edges}));
 if(data.stills.length){
  const dir=new URL(zone+'-stills/',out);await mkdir(dir,{recursive:true});
  await writeFile(new URL('timing.json',dir),JSON.stringify(data.stills.map(({t,phase})=>({t,phase}))));
  for(const [i,s] of data.stills.entries())await writeFile(new URL(String(i).padStart(3,'0')+'.jpg',dir),Buffer.from(s.image.split(',')[1],'base64'));
 }
}
try {
 await page.goto(new URL('?tapTrace=1',base).href,{waitUntil:'domcontentloaded',timeout:50000});
 await button(page,'点击进入游戏').click({timeout:65000});
 await page.locator('#entry[data-face-ready=true]').waitFor({timeout:85000});
 await button(page.frameLocator('#preview'),'确认角色').click({timeout:65000});
 await page.locator('#entry-curtain').waitFor({state:'hidden',timeout:100000});
 frame=await (await page.waitForSelector('#preview',{state:'attached',timeout:50000})).contentFrame();
 await frame.waitForFunction(()=>window.townSlice?.().morning.place==='home',null,{timeout:85000});
 await mark('home');
 await frame.locator('#town-stage').focus();
 await page.keyboard.down('s');
 try{await frame.waitForFunction(()=>window.townSlice()?.homeNavigation?.at(-1)?.result==='finished'&&window.townSlice().morning.place==='street',null,{timeout:35000});}
 finally{await page.keyboard.up('s');}
 await mark('rear');
 if(process.env.G628_BOTH==='1')await sequence('rear');
 if(process.env.G628_FRONT==='1'||process.env.G628_BOTH==='1'){
   if(process.env.G628_BOTH==='1')await walk('z',-14.49,true);
   await walk('x',52.03);
   if(await frame.evaluate(()=>window.townSlice().x>52.24))await walk('x',52.16);
   await walk('z',-6.25,true);
   await walk('z',1.90,true);await walk('z',2.15,true);
   const frontX=Number(process.env.G628_X??59.90);
   await walk('x',frontX,true);
   await mark('front');
   await sequence('front');
 }else await sequence('rear');
 report.passed=true;
 await writeFile(new URL('points.json',out),JSON.stringify(await frame.evaluate(()=>window.jitterProof.vertices)));
}catch(error){report.failure=error.stack;await page.screenshot({path:new URL("failed.jpg",out).pathname,timeout:5000}).catch(()=>{});throw error;}
finally{await writeFile(new URL('route.json',out),JSON.stringify(report,null,2));await browser.close();}
